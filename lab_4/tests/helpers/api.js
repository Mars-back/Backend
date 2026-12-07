const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:8084";

async function request(method, path, body, token) {
    const headers = {
        "Content-Type": "application/json"
    };

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(10000)
    });

    let data = null;

    if (response.status !== 204) {
        try {
            data = await response.json();
        } catch {
            throw new Error(`${method} ${path}: HTTP ${response.status}, expected JSON response`);
        }
    }

    return {
        status: response.status,
        data
    };
}

async function expectStatus(expected, method, path, body, token) {
    const result = await request(method, path, body, token);

    assert.equal(result.status, expected, `${method} ${path}`);

    return result.data;
}

async function login(username, password) {
    const data = await expectStatus(200, "POST", "/login", {
        username,
        password
    });

    assert.equal(data.token_type, "Bearer");
    assert.equal(typeof data.access_token, "string");
    assert.ok(data.access_token);

    return data.access_token;
}

async function getAdminToken() {
    const username = process.env.TEST_ADMIN_USERNAME;
    const password = process.env.TEST_ADMIN_PASSWORD;

    assert.ok(username, "TEST_ADMIN_USERNAME is required");
    assert.ok(password, "TEST_ADMIN_PASSWORD is required");

    const token = await login(username, password);
    const users = await expectStatus(200, "GET", "/users", undefined, token);

    assert.ok(users.some(user =>
        user.username === username.trim().toLowerCase() && user.role === "admin"
    ), "Test account must have the administrator role");

    return token;
}

function createCredentials(name) {
    return {
        name,
        username: `test_${randomUUID()}`,
        password: randomBytes(24).toString("hex")
    };
}

async function registerUser(t, adminToken, name) {
    const credentials = createCredentials(name);

    const user = await expectStatus(
        201,
        "POST",
        "/register",
        credentials
    );

    assert.ok(Number.isInteger(user.id));

    t.after(async () => {
        const result = await request(
            "DELETE",
            `/user/${user.id}`,
            undefined,
            adminToken
        );

        assert.ok([204, 404].includes(result.status));
    });

    assert.equal(user.role, "user");
    assert.equal(user.username, credentials.username);
    assert.equal(user.name, credentials.name);

    return {
        ...credentials,
        id: user.id,
        profile: user
    };
}

module.exports = {
    request,
    expectStatus,
    login,
    getAdminToken,
    createCredentials,
    registerUser
};
