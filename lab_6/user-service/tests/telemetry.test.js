const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { trace, SpanKind } = require("@opentelemetry/api");
const { InMemorySpanExporter, SimpleSpanProcessor } = require("@opentelemetry/sdk-trace-base");
const { InMemoryMetricExporter, PeriodicExportingMetricReader } = require("@opentelemetry/sdk-metrics");
const { initTelemetry, observeHttp, log } = require("../src/telemetry");

const spanExporter = new InMemorySpanExporter();
const metricExporter = new InMemoryMetricExporter();
const reader = new PeriodicExportingMetricReader({ exporter: metricExporter });
const sdk = initTelemetry("test-service", {
    spanProcessors: [new SimpleSpanProcessor(spanExporter)],
    metricReader: reader
});

const express = require("express");
const grpc = require("@grpc/grpc-js");
const AuthService = require("../src/grpc/contract");
const createAuthorizationInterceptor = require("../src/grpc/interceptor");

test("HTTP and gRPC share trace context, metrics and logs", async t => {
    t.after(() => sdk.shutdown());

    const lines = [];
    const originalLog = console.log;
    console.log = line => lines.push(JSON.parse(line));
    t.after(() => { console.log = originalLog; });

    const { interceptor, getContext } = createAuthorizationInterceptor(
        new Map([[AuthService.service.ValidateToken.path, ["user"]]]),
        async () => ({ userId: 1, role: "user" })
    );
    const server = new grpc.Server({ interceptors: [interceptor] });
    t.after(() => server.forceShutdown());
    server.addService(AuthService.service, {
        validateToken(call, callback) {
            assert.ok(getContext(call.metadata));
            assert.ok(trace.getActiveSpan());
            log("info", "gRPC ValidateToken");
            callback(null, { is_valid: true, user_id: "1", roles: ["user"] });
        }
    });
    const grpcPort = await new Promise((resolve, reject) => {
        server.bindAsync("127.0.0.1:0", grpc.ServerCredentials.createInsecure(),
            (error, port) => error ? reject(error) : resolve(port));
    });
    const client = new AuthService(`127.0.0.1:${grpcPort}`, grpc.credentials.createInsecure());
    t.after(() => client.close());

    const app = express();
    app.use(observeHttp);
    app.get("/test", async (req, res) => {
        const metadata = new grpc.Metadata();
        metadata.set("authorization", "Bearer test-token");
        const response = await new Promise((resolve, reject) => {
            client.validateToken({}, metadata, { deadline: new Date(Date.now() + 3000) },
                (error, result) => error ? reject(error) : resolve(result));
        });
        res.json(response);
    });
    const http = app.listen(0, "127.0.0.1");
    await once(http, "listening");
    t.after(() => http.close());

    const traceId = "1234567890abcdef1234567890abcdef";
    const response = await fetch(`http://127.0.0.1:${http.address().port}/test`, {
        headers: { traceparent: `00-${traceId}-1234567890abcdef-01` }
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-trace-id"), traceId);
    assert.equal((await response.json()).is_valid, true);

    const spans = spanExporter.getFinishedSpans().filter(span => span.spanContext().traceId === traceId);
    const httpSpan = spans.find(span => span.kind === SpanKind.SERVER && span.attributes["http.method"] === "GET");
    const clientSpan = spans.find(span => span.kind === SpanKind.CLIENT && span.attributes["rpc.system"] === "grpc");
    const serverSpan = spans.find(span => span.kind === SpanKind.SERVER && span.attributes["rpc.system"] === "grpc");
    assert.ok(httpSpan);
    assert.ok(clientSpan);
    assert.ok(serverSpan);
    assert.equal(clientSpan.parentSpanId, httpSpan.spanContext().spanId);
    assert.equal(serverSpan.parentSpanId, clientSpan.spanContext().spanId);
    const authSpan = spans.find(span => span.name === "grpc.authorize");
    assert.equal(authSpan.parentSpanId, clientSpan.spanContext().spanId);
    assert.ok(lines.some(line => line.message === "HTTP request" && line.trace_id === traceId));
    assert.ok(lines.some(line => line.message === "gRPC ValidateToken" && line.trace_id === traceId &&
        line.span_id === serverSpan.spanContext().spanId));
    assert.ok(!JSON.stringify(lines).includes("test-token"));

    await reader.forceFlush();
    const recorded = metricExporter.getMetrics().flatMap(data =>
        data.scopeMetrics.flatMap(scope => scope.metrics));
    assert.ok(recorded.some(metric => metric.descriptor.name === "app_http_requests" &&
        metric.dataPoints.some(point => point.value === 1)));
    assert.ok(recorded.some(metric => metric.descriptor.name === "app_http_duration" &&
        metric.dataPoints.some(point => point.value.count === 1)));
});
