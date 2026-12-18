const test = require("node:test");
const assert = require("node:assert/strict");

const {
    RpcError,
    processRequest,
    processPayload
} = require("../src/rpc/protocol");

function request(id, params = { amount: 50 }) {
    return {
        jsonrpc: "2.0",
        method: "create_record",
        params,
        id
    };
}

async function invoke(method, params) {
    if (method !== "create_record") {
        throw new RpcError(-32601, "Method not found");
    }

    if (!params || !(params.amount > 0)) {
        throw new RpcError(-32602, "Invalid params");
    }

    return {
        record_id: 101,
        status: "created"
    };
}

test("Single request returns result and matching ID", async () => {
    const result = await processRequest(request(1), invoke);

    assert.deepEqual(result, {
        jsonrpc: "2.0",
        result: {
            record_id: 101,
            status: "created"
        },
        id: 1
    });
});

test("Valid IDs are preserved", async () => {
    for (const id of [0, "", "request-1", null, 1.5]) {
        const result = await processRequest(request(id), invoke);

        assert.equal(result.id, id);
        assert.ok(result.result);
    }
});

test("Invalid request structures are rejected", async () => {
    const invalid = [
        null,
        123,
        true,
        "request",
        [],
        {},
        { jsonrpc: "1.0", method: "create_record" },
        { jsonrpc: "2.0", method: 123 },
        { ...request(1), params: null },
        { ...request(1), params: 123 },
        request(true),
        request({})
    ];

    for (const payload of invalid) {
        const result = await processRequest(payload, invoke);

        assert.equal(result.error.code, -32600);
        assert.equal(result.id, null);
    }
});

test("Unknown method returns Method not found", async () => {
    const result = await processRequest({
        ...request(2),
        method: "unknown_method"
    }, invoke);

    assert.equal(result.error.code, -32601);
    assert.equal(result.id, 2);
});

test("Invalid method parameters return Invalid params", async () => {
    const result = await processRequest(
        request(3, { amount: -10 }),
        invoke
    );

    assert.equal(result.error.code, -32602);
    assert.equal(result.id, 3);
});

test("RPC error data is preserved", async () => {
    const result = await processRequest(request(4), async () => {
        throw new RpcError(
            -32010,
            "Insufficient account balance",
            { code: "insufficient_funds" }
        );
    });

    assert.deepEqual(result.error, {
        code: -32010,
        message: "Insufficient account balance",
        data: {
            code: "insufficient_funds"
        }
    });

    assert.equal(result.id, 4);
});

test("Unexpected errors do not expose internal details", async () => {
    const result = await processRequest(request(5), async () => {
        throw new Error("Private database error");
    });

    assert.deepEqual(result, {
        jsonrpc: "2.0",
        error: {
            code: -32603,
            message: "Internal error"
        },
        id: 5
    });
});

test("Notification executes without returning a response", async () => {
    let calls = 0;

    const result = await processRequest({
        jsonrpc: "2.0",
        method: "create_record"
    }, async () => {
        calls++;
    });

    assert.equal(calls, 1);
    assert.equal(result, undefined);
});

test("Failed notification returns no response", async () => {
    const result = await processRequest({
        jsonrpc: "2.0",
        method: "unknown_method"
    }, invoke);

    assert.equal(result, undefined);
});

test("Empty batch returns one Invalid Request error", async () => {
    const result = await processPayload([], invoke);

    assert.equal(Array.isArray(result), false);
    assert.equal(result.error.code, -32600);
    assert.equal(result.id, null);
});

test("Batch requests execute in order", async () => {
    const calls = [];

    const result = await processPayload([
        request(1, { amount: 100 }),
        request(2, { amount: 45.5 })
    ], async (method, params) => {
        calls.push(params.amount);

        return invoke(method, params);
    });

    assert.deepEqual(calls, [100, 45.5]);
    assert.deepEqual(result.map(item => item.id), [1, 2]);
    assert.ok(result.every(item => item.result));
});

test("Mixed batch preserves successful and failed requests", async () => {
    const result = await processPayload([
        request(1),
        request(2, { amount: -10 }),
        123,
        request(3)
    ], invoke);

    assert.equal(result.length, 4);
    assert.ok(result[0].result);
    assert.equal(result[1].error.code, -32602);
    assert.equal(result[2].error.code, -32600);
    assert.equal(result[2].id, null);
    assert.ok(result[3].result);
});

test("Batch excludes notification responses", async () => {
    const result = await processPayload([
        request(1),
        {
            jsonrpc: "2.0",
            method: "create_record",
            params: { amount: 10 }
        },
        request(2)
    ], invoke);

    assert.equal(result.length, 2);
    assert.deepEqual(result.map(item => item.id), [1, 2]);
});

test("Notification-only batch returns no response", async () => {
    const notification = {
        jsonrpc: "2.0",
        method: "create_record",
        params: { amount: 10 }
    };

    const result = await processPayload([
        notification,
        notification
    ], invoke);

    assert.equal(result, undefined);
});
