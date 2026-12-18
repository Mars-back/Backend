const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { existsSync } = require("node:fs");
const { setTimeout: delay } = require("node:timers/promises");

if (existsSync(".env")) {
    process.loadEnvFile(".env");
}

const userUrl = `http://127.0.0.1:${process.env.USER_API_PORT || 8087}`;
const expenseUrl = `http://127.0.0.1:${process.env.EXPENSE_API_PORT || 8088}`;

async function request(url, method = "GET", body, token, expected = 200) {
    const response = await fetch(url, {
        method,
        headers: {
            ...(body === undefined ? {} : { "Content-Type": "application/json" }),
            ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(5000)
    });
    assert.equal(response.status, expected, `${method} ${url}`);
    return {
        data: await response.json(),
        traceId: response.headers.get("x-trace-id")
    };
}

async function eventually(check) {
    let error;
    for (let i = 0; i < 40; i++) {
        try {
            return await check();
        } catch (err) {
            error = err;
            await delay(2000);
        }
    }
    throw error;
}

async function verifyTrace(traceId, method = "ValidateToken") {
    assert.match(traceId, /^[0-9a-f]{32}$/);
    await eventually(async () => {
        const { data } = await request(`http://127.0.0.1:16686/api/traces/${traceId}`);
        const trace = data.data[0];
        assert.ok(trace);
        const service = span => trace.processes[span.processID].serviceName;
        const tag = (span, key) => span.tags.find(item => item.key === key)?.value;
        const client = trace.spans.find(span => service(span) === "expense-service" &&
            tag(span, "span.kind") === "client" && span.operationName.includes(method));
        const server = trace.spans.find(span => service(span) === "user-service" &&
            tag(span, "span.kind") === "server" && span.operationName.includes(method));
        assert.ok(client, "Expense Service gRPC client span");
        assert.ok(server, "User Service gRPC server span");
        assert.ok(server.references.some(ref => ref.spanID === client.spanID &&
            ref.traceID === traceId && ref.refType === "CHILD_OF"));
        assert.ok(trace.spans.some(span => service(span) === "expense-service" &&
            tag(span, "span.kind") === "server"), "HTTP span");
        assert.ok(trace.spans.some(span => service(span) === "user-service" &&
            span.operationName === "grpc.authorize"), "Authorization span");
    });
}

async function verifyMetric(expression, minimum = 1) {
    await eventually(async () => {
        const endpoint = new URL("http://127.0.0.1:9090/api/v1/query");
        endpoint.searchParams.set("query", expression);
        const { data } = await request(endpoint.href);
        assert.equal(data.status, "success");
        assert.ok(data.data.result.some(item => Number(item.value[1]) >= minimum),
            `Metric not found: ${expression}`);
    });
}

function verifyLogs(traceId) {
    for (const service of ["user-service", "expense-service"]) {
        const lines = execFileSync("docker", ["compose", "logs", "--no-color", "--no-log-prefix", service],
            { encoding: "utf8" });
        const entries = lines.split("\n").flatMap(line => {
            try {
                return [JSON.parse(line)];
            } catch {
                return [];
            }
        });
        assert.ok(entries.some(entry => entry.trace_id === traceId &&
            /^[0-9a-f]{16}$/.test(entry.span_id) && entry.service === service),
        `Missing correlated JSON log in ${service}`);
    }
}

async function main() {
    const username = `obs_${randomBytes(6).toString("hex")}`;
    const password = randomBytes(24).toString("hex");
    const { data: user } = await request(`${userUrl}/register`, "POST",
        { name: "Observability test", username, password }, undefined, 201);
    const { data: login } = await request(`${userUrl}/login`, "POST", { username, password });
    const token = login.access_token;

    await request(`${expenseUrl}/account/me`, "PUT", undefined, token, 201);
    await request(`${expenseUrl}/account/${user.id}/top-up`, "POST", { amount: 100 }, token);
    const { data: category } = await request(`${expenseUrl}/category`, "POST",
        { name: "Observability" }, token, 201);
    const record = { user_id: user.id, category_id: category.id, amount: 10 };
    const rest = await request(`${expenseUrl}/record`, "POST", record, token, 201);
    const rpc = await request(`${expenseUrl}/rpc`, "POST",
        { jsonrpc: "2.0", method: "create_record", params: record, id: 1 }, token);
    assert.equal(rpc.data.result.status, "created");
    const { data: balance } = await request(`${expenseUrl}/account/${user.id}`, "GET", undefined, token);
    assert.equal(balance.balance, 80);

    await verifyTrace(rest.traceId);
    await verifyTrace(rpc.traceId);
    verifyLogs(rpc.traceId);
    console.log(`Jaeger REST trace: http://127.0.0.1:16686/trace/${rest.traceId}`);
    console.log(`Jaeger RPC trace: http://127.0.0.1:16686/trace/${rpc.traceId}`);

    await verifyMetric('sum(app_http_requests_total{service_name="user-service"})');
    await verifyMetric('sum(app_http_requests_total{service_name="expense-service"})');
    await verifyMetric('sum(app_http_duration_seconds_count{service_name="expense-service"})');
    await verifyMetric("sum(app_users_registered_total)");
    await verifyMetric("sum(app_expense_records_created_total)", 2);
    await verifyMetric('up{job="otel-collector"}');

    const credentials = Buffer.from(`admin:${process.env.GRAFANA_ADMIN_PASSWORD || "admin"}`).toString("base64");
    await eventually(async () => {
        const response = await fetch("http://127.0.0.1:3000/api/dashboards/uid/lab6-observability", {
            headers: { Authorization: `Basic ${credentials}` },
            signal: AbortSignal.timeout(5000)
        });
        assert.equal(response.status, 200);
        const data = await response.json();
        assert.equal(data.meta.provisioned, true);
        assert.equal(data.dashboard.panels.length, 6);
    });

    console.log("Observability checks passed");
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
