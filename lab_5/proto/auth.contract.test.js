const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const AuthService = require(
    path.resolve(process.cwd(), "src/grpc/contract.js")
);

const method = AuthService.service.ValidateToken;

test("AuthService defines a unary ValidateToken method", () => {
    assert.equal(method.path, "/auth.AuthService/ValidateToken");
    assert.equal(method.requestStream, false);
    assert.equal(method.responseStream, false);
});

test("AuthService generates a client stub", () => {
    assert.equal(
        typeof AuthService.prototype.validateToken,
        "function"
    );
});

test("ValidateToken request supports Protobuf serialization", () => {
    const request = {
        token: "test-token"
    };

    const encoded = method.requestSerialize(request);

    assert.ok(Buffer.isBuffer(encoded));

    const decoded = method.requestDeserialize(encoded);

    assert.deepEqual(decoded, request);
});

test("ValidateToken response supports Protobuf serialization", () => {
    const response = {
        is_valid: true,
        user_id: "1",
        roles: ["user"]
    };

    const encoded = method.responseSerialize(response);

    assert.ok(Buffer.isBuffer(encoded));

    const decoded = method.responseDeserialize(encoded);

    assert.deepEqual(decoded, response);
});

const checkUserMethod = AuthService.service.CheckUser;

test("AuthService defines a unary CheckUser method", () => {
    assert.equal(checkUserMethod.path, "/auth.AuthService/CheckUser");
    assert.equal(checkUserMethod.requestStream, false);
    assert.equal(checkUserMethod.responseStream, false);

    assert.equal(
        typeof AuthService.prototype.checkUser,
        "function"
    );
});

test("CheckUser request supports Protobuf serialization", () => {
    const request = {
        user_id: 1
    };

    const encoded = checkUserMethod.requestSerialize(request);

    assert.ok(Buffer.isBuffer(encoded));

    const decoded = checkUserMethod.requestDeserialize(encoded);

    assert.deepEqual(decoded, request);
});

test("CheckUser response supports Protobuf serialization", () => {
    for (const exists of [true, false]) {
        const response = { exists };

        const encoded = checkUserMethod.responseSerialize(response);

        assert.ok(Buffer.isBuffer(encoded));

        const decoded = checkUserMethod.responseDeserialize(encoded);

        assert.deepEqual(decoded, response);
    }
});
