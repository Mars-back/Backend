const test = require("node:test");
const assert = require("node:assert/strict");
const grpc = require("@grpc/grpc-js");

const AuthService = require("../src/grpc/contract");
const createAuthorizationInterceptor =
    require("../src/grpc/interceptor");

test("gRPC authorization interceptor", async t => {
    const identities = new Map([
        ["user-token", { userId: 1, role: "user" }],
        ["admin-token", { userId: 2, role: "admin" }],
        ["auditor-token", { userId: 3, role: "auditor" }]
    ]);

    async function resolveIdentity(token) {
        await new Promise(resolve => setImmediate(resolve));

        if (token === "database-error") {
            throw new Error("Test database failure");
        }

        return identities.get(token) || null;
    }

    const methodRoles = new Map([
        [
            AuthService.service.ValidateToken.path,
            ["user", "admin"]
        ]
    ]);

    const { interceptor, getContext } =
        createAuthorizationInterceptor(
            methodRoles,
            resolveIdentity
        );

    const server = new grpc.Server({
        interceptors: [interceptor]
    });

    let handlerCalls = 0;

    server.addService(AuthService.service, {
        validateToken(call, callback) {
            handlerCalls++;

            const context = getContext(call.metadata);

            assert.ok(context);

            callback(null, {
                is_valid: true,
                user_id: String(context.identity.userId),
                roles: [context.identity.role]
            });
        }
    });

    t.after(() => server.forceShutdown());

    const port = await new Promise((resolve, reject) => {
        server.bindAsync(
            "127.0.0.1:0",
            grpc.ServerCredentials.createInsecure(),
            (error, port) => {
                if (error) {
                    reject(error);
                    return;
                }

                resolve(port);
            }
        );
    });

    const client = new AuthService(
        `127.0.0.1:${port}`,
        grpc.credentials.createInsecure()
    );

    t.after(() => client.close());

    function request(authorization, extraMetadata = {}) {
        const metadata = new grpc.Metadata();

        if (authorization !== undefined) {
            metadata.set("authorization", authorization);
        }

        for (const [key, value] of Object.entries(extraMetadata)) {
            metadata.set(key, value);
        }

        return new Promise((resolve, reject) => {
            client.validateToken(
                {},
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

    await t.test("Valid identity reaches the handler", async () => {
        const response = await request("Bearer user-token");

        assert.equal(response.is_valid, true);
        assert.equal(response.user_id, "1");
        assert.deepEqual(response.roles, ["user"]);
    });

    await t.test("Missing token never reaches the handler", async () => {
        const before = handlerCalls;

        await assert.rejects(
            () => request(),
            { code: grpc.status.UNAUTHENTICATED }
        );

        assert.equal(handlerCalls, before);
    });

    await t.test("Invalid token never reaches the handler", async () => {
        const before = handlerCalls;

        await assert.rejects(
            () => request("Bearer invalid-token"),
            { code: grpc.status.UNAUTHENTICATED }
        );

        assert.equal(handlerCalls, before);
    });

    await t.test("Malformed metadata is rejected", async () => {
        const before = handlerCalls;

        await assert.rejects(
            () => request("Invalid user-token"),
            { code: grpc.status.UNAUTHENTICATED }
        );

        assert.equal(handlerCalls, before);
    });

    await t.test("Disallowed role is rejected", async () => {
        const before = handlerCalls;

        await assert.rejects(
            () => request("Bearer auditor-token"),
            { code: grpc.status.PERMISSION_DENIED }
        );

        assert.equal(handlerCalls, before);
    });

    await t.test("Client cannot override the verified role", async () => {
        const response = await request(
            "Bearer user-token",
            {
                role: "admin",
                user_id: "999"
            }
        );

        assert.equal(response.user_id, "1");
        assert.deepEqual(response.roles, ["user"]);
    });

    await t.test("Concurrent calls preserve separate identities", async () => {
        const [user, admin] = await Promise.all([
            request("Bearer user-token"),
            request("Bearer admin-token")
        ]);

        assert.equal(user.user_id, "1");
        assert.deepEqual(user.roles, ["user"]);

        assert.equal(admin.user_id, "2");
        assert.deepEqual(admin.roles, ["admin"]);
    });

    await t.test("Identity resolver failure denies access", async () => {
        const before = handlerCalls;

        await assert.rejects(
            () => request("Bearer database-error"),
            { code: grpc.status.INTERNAL }
        );

        assert.equal(handlerCalls, before);
    });

    await t.test("Unconfigured method is denied by default", async () => {
        const before = handlerCalls;
        const methodPath = AuthService.service.ValidateToken.path;

        methodRoles.delete(methodPath);

        try {
            await assert.rejects(
                () => request("Bearer admin-token"),
                { code: grpc.status.PERMISSION_DENIED }
            );

            assert.equal(handlerCalls, before);
        } finally {
            methodRoles.set(methodPath, ["user", "admin"]);
        }
    });
});
