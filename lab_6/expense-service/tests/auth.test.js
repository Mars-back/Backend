const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const grpc = require("@grpc/grpc-js");

const createAuthenticate = require("../src/middleware/authenticate");
const authorize = require("../src/middleware/authorize");
const { errorHandler } = require("../src/middleware/errorHandler");

test("Expense Service authentication and RBAC", async t => {
    const identities = new Map([
        ["user-token", { userId: 1, role: "user" }],
        ["admin-token", { userId: 2, role: "admin" }],
        ["auditor-token", { userId: 3, role: "auditor" }]
    ]);

    const failures = new Map([
        ["denied-token", grpc.status.PERMISSION_DENIED],
        ["unavailable-token", grpc.status.UNAVAILABLE],
        ["timeout-token", grpc.status.DEADLINE_EXCEEDED],
        ["internal-token", grpc.status.INTERNAL]
    ]);

    let resolverCalls = 0;
    let handlerCalls = 0;

    async function validateToken(token) {
        resolverCalls++;

        if (identities.has(token)) {
            return identities.get(token);
        }

        throw Object.assign(new Error("Authentication failed"), {
            code: failures.get(token) ?? grpc.status.UNAUTHENTICATED
        });
    }

    const authenticate = createAuthenticate(validateToken);
    const app = express();

    function handler(req, res) {
        handlerCalls++;
        res.json(req.auth);
    }

    app.get("/read",
        authenticate,
        authorize("user", "auditor", "admin"),
        handler
    );

    app.post("/write",
        authenticate,
        authorize("user", "admin"),
        handler
    );

    app.get("/admin",
        authenticate,
        authorize("admin"),
        handler
    );

    app.get("/without-authentication",
        authorize("admin"),
        handler
    );

    app.use(errorHandler);

    const server = http.createServer(app);

    await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
    });

    t.after(() => new Promise(resolve => {
        server.close(resolve);
    }));

    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    async function request(method, path, authorization) {
        const headers = ["Host", new URL(baseUrl).host];

        for (const value of authorization) {
            headers.push("Authorization", value);
        }

        const response = await new Promise((resolve, reject) => {
            const req = http.request(`${baseUrl}${path}`, {
                method,
                headers,
                signal: AbortSignal.timeout(5000)
            }, res => {
                let body = "";

                res.setEncoding("utf8");

                res.on("data", chunk => {
                    body += chunk;
                });

                res.on("error", reject);

                res.on("end", () => resolve({
                    status: res.statusCode,
                    challenge: res.headers["www-authenticate"],
                    body
                }));
            });

            req.on("error", reject);
            req.end();
        });

        return {
            ...response,
            body: JSON.parse(response.body)
        };
    }

    const cases = [
        ["Valid user", "GET", "/read",
            ["Bearer user-token"], 200, "user-token", 1],
        ["Missing token", "GET", "/read",
            [], 401, "unauthorized", 0],
        ["Malformed token", "GET", "/read",
            ["Basic user-token"], 401, "unauthorized", 0],
        ["Combined authorization", "GET", "/read",
            ["Bearer user-token, Bearer admin-token"], 401, "unauthorized", 0],
        ["Duplicate authorization", "GET", "/read",
            ["Bearer user-token", "Bearer admin-token"], 401, "unauthorized", 0],
        ["Invalid token", "GET", "/read",
            ["Bearer invalid-token"], 401, "unauthorized", 1],
        ["User can write", "POST", "/write",
            ["Bearer user-token"], 200, "user-token", 1],
        ["Auditor can read", "GET", "/read",
            ["Bearer auditor-token"], 200, "auditor-token", 1],
        ["Auditor cannot write", "POST", "/write",
            ["Bearer auditor-token"], 403, "forbidden", 1],
        ["Admin access", "GET", "/admin",
            ["Bearer admin-token"], 200, "admin-token", 1],
        ["User cannot access admin route", "GET", "/admin",
            ["Bearer user-token"], 403, "forbidden", 1],
        ["Permission denied", "GET", "/read",
            ["Bearer denied-token"], 403, "forbidden", 1],
        ["User Service unavailable", "GET", "/read",
            ["Bearer unavailable-token"], 503, "service_unavailable", 1],
        ["gRPC timeout", "GET", "/read",
            ["Bearer timeout-token"], 504, "gateway_timeout", 1],
        ["gRPC internal error", "GET", "/read",
            ["Bearer internal-token"], 502, "bad_gateway", 1],
        ["Missing authentication middleware", "GET", "/without-authentication",
            [], 401, "unauthorized", 0]
    ];

    for (const [name, method, path, headers, status, expected, calls] of cases) {
        await t.test(name, async () => {
            const resolverBefore = resolverCalls;
            const handlerBefore = handlerCalls;

            const response = await request(method, path, headers);

            assert.equal(response.status, status);
            assert.equal(resolverCalls - resolverBefore, calls);

            if (status === 200) {
                assert.deepEqual(response.body, identities.get(expected));
                assert.equal(handlerCalls - handlerBefore, 1);
            } else {
                assert.equal(response.body.error, expected);
                assert.equal(handlerCalls, handlerBefore);
            }

            if (status === 401 && path !== "/without-authentication") {
                assert.equal(response.challenge, "Bearer");
            }
        });
    }
});
