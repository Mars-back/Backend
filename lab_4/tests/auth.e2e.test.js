const test = require("node:test");
const assert = require("node:assert/strict");
const {
    request,
    expectStatus,
    login,
    getAdminToken,
    createCredentials,
    registerUser
} = require("./helpers/api");

test("Authentication API", async (t) => {
    const adminToken = await getAdminToken();
    const user = await registerUser(t, adminToken, "Authentication Test User");

    let token;

    async function rejectRegistration(data) {
        const result = await request("POST", "/register", data);

        if (result.status === 201 && Number.isInteger(result.data.id)) {
            const userId = result.data.id;

            t.after(async () => {
                await expectStatus(
                    204,
                    "DELETE",
                    `/user/${userId}`,
                    undefined,
                    adminToken
                );
            });
        }

        assert.equal(result.status, 400);
        assert.equal(result.data.error, "invalid_request");
    }

    await t.test("Healthcheck endpoints are public", async () => {
        const live = await expectStatus(200, "GET", "/healthz/live");
        const ready = await expectStatus(200, "GET", "/healthz/ready");

        assert.equal(live.status, "alive");
        assert.ok(Number.isFinite(Date.parse(live.timestamp)));

        assert.equal(ready.status, "ready");
        assert.equal(ready.database, "connected");
    });

    await t.test("Registration returns a safe user profile", () => {
        assert.deepEqual(
            Object.keys(user.profile).sort(),
            ["id", "name", "role", "username"]
        );

        assert.equal(user.profile.role, "user");
    });

    await t.test("Duplicate username is rejected", async () => {
        const data = await expectStatus(409, "POST", "/register", {
            name: "Duplicate User",
            username: user.username.toUpperCase(),
            password: user.password
        });

        assert.equal(data.error, "conflict");
    });

    await t.test("Invalid registration data is rejected", async () => {
        await rejectRegistration({
            ...createCredentials("Invalid Password"),
            password: "short"
        });

        await rejectRegistration({
            ...createCredentials("Invalid Username"),
            username: "invalid username"
        });

        await rejectRegistration({
            ...createCredentials("Invalid Name"),
            name: "   "
        });
    });

    await t.test("Registration cannot assign administrator role", async () => {
        await rejectRegistration({
            ...createCredentials("Role Test User"),
            role: "admin"
        });
    });

    await t.test("Valid credentials return an access token", async () => {
        token = await login(
            user.username.toUpperCase(),
            user.password
        );

        assert.equal(token.split(".").length, 3);
    });

    await t.test("Invalid credentials are rejected", async () => {
        const wrongPassword = await expectStatus(401, "POST", "/login", {
            username: user.username,
            password: "WrongPassword123!"
        });

        const unknownUser = await expectStatus(401, "POST", "/login", {
            username: createCredentials("Unknown User").username,
            password: "WrongPassword123!"
        });

        assert.equal(wrongPassword.error, "unauthorized");
        assert.deepEqual(wrongPassword, unknownUser);
    });

    await t.test("Missing and invalid access tokens are rejected", async () => {
        const missing = await expectStatus(
            401,
            "GET",
            `/user/${user.id}`
        );

        const invalid = await expectStatus(
            401,
            "GET",
            `/user/${user.id}`,
            undefined,
            "invalid-token"
        );

        assert.equal(missing.error, "unauthorized");
        assert.equal(invalid.error, "unauthorized");
    });

    await t.test("Authenticated user can read own profile", async () => {
        const profile = await expectStatus(
            200,
            "GET",
            `/user/${user.id}`,
            undefined,
            token
        );

        assert.deepEqual(profile, user.profile);

        const account = await expectStatus(
            200,
            "GET",
            `/account/${user.id}`,
            undefined,
            token
        );

        assert.equal(account.user_id, user.id);
        assert.equal(account.balance, 0);
    });

    await t.test("Deleted user cannot reuse access token", async () => {
        await expectStatus(
            204,
            "DELETE",
            `/user/${user.id}`,
            undefined,
            adminToken
        );

        await expectStatus(
            401,
            "GET",
            `/user/${user.id}`,
            undefined,
            token
        );

        await expectStatus(
            404,
            "GET",
            `/account/${user.id}`,
            undefined,
            adminToken
        );
    });
});
