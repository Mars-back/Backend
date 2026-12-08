const test = require("node:test");
const assert = require("node:assert/strict");

const { ApiError } = require("../src/middleware/errorHandler");
const { createRpcInvoker } = require("../src/rpc/methods");
const { processRequest } = require("../src/rpc/protocol");

const params = {
    user_id: 1,
    category_id: 2,
    amount: 50
};

function request(input = params) {
    return {
        jsonrpc: "2.0",
        method: "create_record",
        params: input,
        id: 1
    };
}

test("RPC invokes the shared record operation", async () => {
    const req = { auth: { userId: 1, role: "user" } };
    const res = {};
    const checkUser = async () => true;

    let calls = 0;

    const invoke = createRpcInvoker(
        req,
        res,
        checkUser,
        async (...args) => {
            calls++;

            assert.equal(args[0], req);
            assert.equal(args[1], res);
            assert.deepEqual(args[2], params);
            assert.equal(args[3], checkUser);

            return { id: 101 };
        }
    );

    const result = await processRequest(request(), invoke);

    assert.deepEqual(result, {
        jsonrpc: "2.0",
        result: {
            record_id: 101,
            status: "created"
        },
        id: 1
    });

    assert.equal(calls, 1);
});

test("Unknown method cannot invoke financial operations", async () => {
    let calls = 0;

    const invoke = createRpcInvoker(
        {},
        {},
        null,
        async () => {
            calls++;
        }
    );

    for (const method of ["unknown", "constructor", "__proto__"]) {
        const result = await processRequest({
            ...request(),
            method
        }, invoke);

        assert.equal(result.error.code, -32601);
    }

    assert.equal(calls, 0);
});

test("Application errors map to correct RPC codes", async () => {
    const cases = [
        [400, "invalid_request", -32602],
        [401, "unauthorized", -32001],
        [403, "forbidden", -32003],
        [404, "not_found", -32004],
        [409, "conflict", -32009],
        [400, "insufficient_funds", -32010],
        [502, "bad_gateway", -32050],
        [503, "service_unavailable", -32050],
        [504, "gateway_timeout", -32050]
    ];

    for (const [status, code, expected] of cases) {
        const invoke = createRpcInvoker(
            {},
            {},
            null,
            async () => {
                throw new ApiError(status, code, "Test error");
            }
        );

        const result = await processRequest(request(), invoke);

        assert.equal(result.error.code, expected);
        assert.equal(result.error.data.code, code);
        assert.equal(result.id, 1);
        assert.equal(Object.hasOwn(result, "result"), false);
    }
});

test("Unexpected application errors remain private", async () => {
    const invoke = createRpcInvoker(
        {},
        {},
        null,
        async () => {
            throw new Error("Private database information");
        }
    );

    const result = await processRequest(request(), invoke);

    assert.deepEqual(result.error, {
        code: -32603,
        message: "Internal error"
    });
});

test("Real shared operation rejects auditor writes", async () => {
    const req = {
        auth: { userId: 1, role: "auditor" }
    };

    const invoke = createRpcInvoker(req, {}, null);
    const result = await processRequest(request(), invoke);

    assert.equal(result.error.code, -32003);
});

test("Real shared operation rejects invalid parameters", async () => {
    const req = {
        auth: { userId: 1, role: "user" }
    };

    const invoke = createRpcInvoker(req, {}, null);

    const result = await processRequest(
        request({ ...params, amount: -50 }),
        invoke
    );

    assert.equal(result.error.code, -32602);
});

test("Real shared operation rejects foreign user records", async () => {
    const req = {
        auth: { userId: 1, role: "user" }
    };

    let calls = 0;

    const invoke = createRpcInvoker(req, {}, async () => {
        calls++;

        return true;
    });

    const result = await processRequest(
        request({ ...params, user_id: 2 }),
        invoke
    );

    assert.equal(result.error.code, -32004);
    assert.equal(calls, 0);
});

test("Admin cannot create a record for a missing user", async () => {
    const req = {
        auth: { userId: 2, role: "admin" },
        get: () => "Bearer test-token"
    };

    let calls = 0;

    const invoke = createRpcInvoker(
        req,
        {},
        async (token, userId) => {
            calls++;

            assert.equal(token, "test-token");
            assert.equal(userId, 1);

            return false;
        }
    );

    const result = await processRequest(request(), invoke);

    assert.equal(result.error.code, -32004);
    assert.equal(calls, 1);
});
