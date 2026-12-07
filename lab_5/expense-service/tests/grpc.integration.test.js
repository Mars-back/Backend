const test = require("node:test");
const assert = require("node:assert/strict");
const grpc = require("@grpc/grpc-js");

const AuthService = require("../src/grpc/contract");
const {
    validateToken,
    closeAuthClient
} = require("../src/grpc/client");

const userToken = process.env.TEST_USER_TOKEN;
const adminToken = process.env.TEST_ADMIN_TOKEN;

assert.ok(userToken, "TEST_USER_TOKEN is required");
assert.ok(adminToken, "TEST_ADMIN_TOKEN is required");

const rawClient = new AuthService(
    process.env.USER_GRPC_ADDRESS || "user-service:50051",
    grpc.credentials.createInsecure()
);

function rawRequest(token, authorization = []) {
    const metadata = new grpc.Metadata();

    for (const value of authorization) {
        metadata.add("authorization", value);
    }

    return new Promise((resolve, reject) => {
        rawClient.validateToken(
            { token },
            metadata,
            { deadline: new Date(Date.now() + 3000) },
            (error, response) => {
                if (error) {
                    reject(error);
                    return;
                }

                resolve(response);
            }
        );
    });
}

test.after(() => {
    rawClient.close();
    closeAuthClient();
});

test("gRPC validates a user access token", async () => {
    const identity = await validateToken(userToken);

    assert.ok(Number.isInteger(identity.userId));
    assert.ok(identity.userId > 0);
    assert.equal(identity.role, "user");
});

test("gRPC validates an administrator access token", async () => {
    const identity = await validateToken(adminToken);

    assert.ok(Number.isInteger(identity.userId));
    assert.ok(identity.userId > 0);
    assert.equal(identity.role, "admin");
});

test("Token in metadata is sufficient", async () => {
    const response = await rawRequest("", [
        `Bearer ${userToken}`
    ]);

    assert.equal(response.is_valid, true);
    assert.deepEqual(response.roles, ["user"]);
});

test("Token in request body without metadata is rejected", async () => {
    await assert.rejects(
        () => rawRequest(userToken),
        { code: grpc.status.UNAUTHENTICATED }
    );
});

test("Missing access token is rejected", async () => {
    await assert.rejects(
        () => rawRequest(""),
        { code: grpc.status.UNAUTHENTICATED }
    );
});

test("Invalid access token is rejected", async () => {
    await assert.rejects(
        () => validateToken("invalid-token"),
        { code: grpc.status.UNAUTHENTICATED }
    );
});

test("Different body and metadata tokens are rejected", async () => {
    await assert.rejects(
        () => rawRequest(adminToken, [
            `Bearer ${userToken}`
        ]),
        { code: grpc.status.UNAUTHENTICATED }
    );
});


test("gRPC client rejects multiple authorization values", async () => {
    await assert.rejects(
        () => rawRequest(userToken, [
            `Bearer ${userToken}`,
            `Bearer ${adminToken}`
        ]),
        {
            code: grpc.status.INTERNAL,
            details: "\"authorization\" metadata cannot have multiple values"
        }
    );
});

test("Server rejects malformed authorization metadata", async () => {
    await assert.rejects(
        () => rawRequest(userToken, [
            `Bearer ${userToken}, Bearer ${adminToken}`
        ]),
        {
            code: grpc.status.UNAUTHENTICATED
        }
    );
});

test("Token with modified signature is rejected", async () => {
    const parts = userToken.split(".");

    parts[2] = (parts[2][0] === "A" ? "B" : "A") +
        parts[2].slice(1);

    await assert.rejects(
        () => validateToken(parts.join(".")),
        { code: grpc.status.UNAUTHENTICATED }
    );
});
