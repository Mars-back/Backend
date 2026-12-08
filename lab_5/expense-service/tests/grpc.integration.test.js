const test = require("node:test");
const assert = require("node:assert/strict");
const grpc = require("@grpc/grpc-js");

const AuthService = require("../src/grpc/contract");
const {
    validateToken,
    checkUser,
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

function rawRequest(token, authorization = [], method = "validateToken", request = { token }) {
    const metadata = new grpc.Metadata();

    for (const value of authorization) {
        metadata.add("authorization", value);
    }

    return new Promise((resolve, reject) => {
        rawClient[method](
            request,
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

test("Administrator can check existing users", async () => {
    const user = await validateToken(userToken);
    const admin = await validateToken(adminToken);

    assert.equal(await checkUser(adminToken, user.userId), true);
    assert.equal(await checkUser(adminToken, admin.userId), true);
});

test("Nonexistent user returns false", async () => {
    assert.equal(await checkUser(adminToken, 2147483647), false);
});

test("Regular user cannot call CheckUser", async () => {
    const identity = await validateToken(userToken);

    await assert.rejects(
        () => checkUser(userToken, identity.userId),
        { code: grpc.status.PERMISSION_DENIED }
    );
});

test("CheckUser requires authorization metadata", async () => {
    await assert.rejects(
        () => rawRequest("", [], "checkUser", { user_id: 1 }),
        { code: grpc.status.UNAUTHENTICATED }
    );
});

test("CheckUser rejects an invalid access token", async () => {
    await assert.rejects(
        () => checkUser("invalid-token", 1),
        { code: grpc.status.UNAUTHENTICATED }
    );
});

test("CheckUser server rejects invalid user IDs", async () => {
    for (const userId of [0, -1]) {
        await assert.rejects(
            () => rawRequest("", [
                `Bearer ${adminToken}`
            ], "checkUser", { user_id: userId }),
            { code: grpc.status.INVALID_ARGUMENT }
        );
    }
});

test("CheckUser client rejects invalid user IDs", async () => {
    for (const userId of [0, -1, 1.5, 2147483648, "1"]) {
        await assert.rejects(
            () => checkUser(adminToken, userId),
            { code: grpc.status.INVALID_ARGUMENT }
        );
    }
});
