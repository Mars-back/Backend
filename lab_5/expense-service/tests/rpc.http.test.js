const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");

const createAuthenticate = require("../src/middleware/authenticate");
const createRpcRouter = require("../src/routes/rpc");
const { notFound, errorHandler } = require("../src/middleware/errorHandler");

let server;
let baseUrl;
let authCalls = 0;

const request = {
    jsonrpc: "2.0",
    method: "unknown_method",
    id: 1
};

test.before(async () => {
    const app = express();

    const authenticate = createAuthenticate(async token => {
        authCalls++;

        return {
            userId: 1,
            role: token === "auditor-token" ? "auditor" : "user"
        };
    });

    app.use(createRpcRouter(authenticate, async () => false));
    app.use(notFound);
    app.use(errorHandler);

    await new Promise(resolve => {
        server = app.listen(0, "127.0.0.1", resolve);
    });

    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
    await new Promise((resolve, reject) => {
        server.close(error => {
            if (error) {
                reject(error);
                return;
            }

            resolve();
        });
    });
});

async function post(
    body,
    token = "user-token",
    contentType = "application/json"
) {
    const headers = {
        "Content-Type": contentType
    };

    if (token !== null) {
        headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${baseUrl}/rpc`, {
        method: "POST",
        headers,
        body
    });

    const raw = await response.text();

    return {
        status: response.status,
        headers: response.headers,
        body: raw ? JSON.parse(raw) : undefined
    };
}

test("Malformed JSON returns Parse error before authentication", async () => {
    const before = authCalls;
    const result = await post("{");

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, -32700);
    assert.equal(result.body.id, null);
    assert.equal(authCalls, before);
});

test("Empty body returns Parse error", async () => {
    const result = await post("");

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, -32700);
});

test("Valid JSON with invalid structure returns Invalid Request", async () => {
    for (const body of ["null", "123", "true", "[]", "{}"]) {
        const result = await post(body);

        assert.equal(result.status, 200);
        assert.equal(result.body.error.code, -32600);
    }
});

test("Unsupported Content-Type is rejected", async () => {
    const result = await post("{}", "user-token", "text/plain");

    assert.equal(result.status, 415);
});

test("Oversized body is rejected before authentication", async () => {
    const before = authCalls;
    const result = await post(JSON.stringify("x".repeat(102401)));

    assert.equal(result.status, 413);
    assert.equal(authCalls, before);
});

test("Batch size limit is enforced", async () => {
    const before = authCalls;

    const oversized = await post(JSON.stringify(
        Array.from({ length: 21 }, (_, id) => ({
            ...request,
            id
        }))
    ));

    assert.equal(oversized.status, 413);
    assert.equal(authCalls, before);

    const allowed = await post(JSON.stringify(
        Array.from({ length: 20 }, (_, id) => ({
            ...request,
            id
        }))
    ));

    assert.equal(allowed.status, 200);
    assert.equal(allowed.body.length, 20);
    assert.equal(authCalls, before + 1);
});

test("Missing authorization returns HTTP 401", async () => {
    const result = await post(JSON.stringify(request), null);

    assert.equal(result.status, 401);
    assert.equal(result.headers.get("www-authenticate"), "Bearer");
});

test("Unknown method returns JSON-RPC error over HTTP 200", async () => {
    const result = await post(JSON.stringify(request));

    assert.equal(result.status, 200);
    assert.equal(result.body.error.code, -32601);
    assert.equal(result.body.id, 1);
});

test("Invalid record parameters return Invalid params", async () => {
    const result = await post(JSON.stringify({
        ...request,
        method: "create_record",
        params: {
            user_id: 1,
            category_id: 2,
            amount: -50
        }
    }));

    assert.equal(result.status, 200);
    assert.equal(result.body.error.code, -32602);
});

test("Auditor cannot create records through RPC", async () => {
    const result = await post(JSON.stringify({
        ...request,
        method: "create_record",
        params: {
            user_id: 1,
            category_id: 2,
            amount: 50
        }
    }), "auditor-token");

    assert.equal(result.status, 200);
    assert.equal(result.body.error.code, -32003);
});

test("Mixed batch returns only expected responses", async () => {
    const before = authCalls;

    const result = await post(JSON.stringify([
        request,
        123,
        {
            jsonrpc: "2.0",
            method: "unknown_method"
        },
        {
            ...request,
            method: "create_record",
            params: {},
            id: 2
        }
    ]));

    assert.equal(result.status, 200);
    assert.equal(result.body.length, 3);

    assert.deepEqual(
        result.body.map(item => item.error.code),
        [-32601, -32600, -32602]
    );

    assert.deepEqual(
        result.body.map(item => item.id),
        [1, null, 2]
    );

    assert.equal(authCalls, before + 1);
});

test("Notifications return HTTP 204 without a body", async () => {
    const notification = {
        jsonrpc: "2.0",
        method: "unknown_method"
    };

    for (const payload of [
        notification,
        [notification, notification]
    ]) {
        const result = await post(JSON.stringify(payload));

        assert.equal(result.status, 204);
        assert.equal(result.body, undefined);
    }
});
