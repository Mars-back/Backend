const { context, trace, metrics } = require("@opentelemetry/api");

let requests;
let duration;
let name = "backend";

function initTelemetry(serviceName, options = {}) {
    const { NodeSDK } = require("@opentelemetry/sdk-node");
    const { Resource } = require("@opentelemetry/resources");
    const { OTLPTraceExporter } = require("@opentelemetry/exporter-trace-otlp-grpc");
    const { OTLPMetricExporter } = require("@opentelemetry/exporter-metrics-otlp-grpc");
    const { PeriodicExportingMetricReader, View, ExplicitBucketHistogramAggregation } = require("@opentelemetry/sdk-metrics");
    const { HttpInstrumentation } = require("@opentelemetry/instrumentation-http");
    const { GrpcInstrumentation } = require("@opentelemetry/instrumentation-grpc");
    const { PgInstrumentation } = require("@opentelemetry/instrumentation-pg");

    const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT || "http://otel-collector:4317";
    const sdk = new NodeSDK({
        autoDetectResources: false,
        resource: new Resource({ "service.name": serviceName }),
        traceExporter: new OTLPTraceExporter({ url: endpoint }),
        metricReader: new PeriodicExportingMetricReader({
            exporter: new OTLPMetricExporter({ url: endpoint }),
            exportIntervalMillis: 5000
        }),
        views: [new View({
            instrumentName: "app_http_duration",
            aggregation: new ExplicitBucketHistogramAggregation([0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5])
        })],
        instrumentations: [
            new HttpInstrumentation(),
            new GrpcInstrumentation(),
            new PgInstrumentation({ enhancedDatabaseReporting: false })
        ],
        ...options
    });

    sdk.start();
    name = serviceName;
    requests = count("app_http_requests");
    duration = metrics.getMeter("backend").createHistogram("app_http_duration", { unit: "s" });

    return sdk;
}

function log(level, message, attributes = {}) {
    const span = trace.getSpan(context.active())?.spanContext();
    const valid = span && trace.isSpanContextValid(span);
    const entry = {
        timestamp: new Date().toISOString(),
        level,
        service: process.env.OTEL_SERVICE_NAME || name,
        message,
        ...attributes,
        trace_id: valid ? span.traceId : "0",
        span_id: valid ? span.spanId : "0"
    };
    console.log(JSON.stringify(entry));
}

function observeHttp(req, res, next) {
    const start = process.hrtime.bigint();
    const requestContext = context.active();
    const span = trace.getSpan(requestContext);
    const spanContext = span?.spanContext();

    if (spanContext && trace.isSpanContextValid(spanContext)) {
        res.setHeader("X-Trace-Id", spanContext.traceId);
    }

    res.once("finish", () => {
        const seconds = Number(process.hrtime.bigint() - start) / 1e9;
        const attributes = {
            method: req.method,
            route: req.route?.path || "unmatched",
            status: String(res.statusCode)
        };
        requests.add(1, attributes);
        duration.record(seconds, attributes);
        context.with(requestContext, () => {
            log(res.statusCode >= 500 ? "error" : "info", "HTTP request", {
                ...attributes,
                duration_ms: Math.round(seconds * 1000)
            });
        });
    });

    next();
}

function count(name) {
    return metrics.getMeter("backend").createCounter(name);
}

function stopOnSignal(sdk) {
    for (const signal of ["SIGINT", "SIGTERM"]) {
        process.once(signal, async () => {
            try {
                await sdk.shutdown();
            } finally {
                process.exit(0);
            }
        });
    }
}

module.exports = { initTelemetry, observeHttp, log, count, stopOnSignal };
