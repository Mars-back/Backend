const test = require("node:test");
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

    return {
        status: response.status,
        data: response.status === 204 ? null : await response.json()
    };
}

test("Concurrent account transactions", async (t) => {
    const adminUsername = process.env.TEST_ADMIN_USERNAME;
    const adminPassword = process.env.TEST_ADMIN_PASSWORD;

    assert.ok(adminUsername, "TEST_ADMIN_USERNAME is required");
    assert.ok(adminPassword, "TEST_ADMIN_PASSWORD is required");

    const adminLogin = await request("POST", "/login", {
        username: adminUsername,
        password: adminPassword
    });

    assert.equal(adminLogin.status, 200);

    const adminToken = adminLogin.data.access_token;

    const username = `concurrency_${randomUUID()}`;
    const password = randomBytes(24).toString("hex");

    const user = await request("POST", "/register", {
        name: "Concurrency Test User",
        username,
        password
    });

    assert.equal(user.status, 201);

    const userId = user.data.id;

    t.after(async () => {
        const result = await request(
            "DELETE",
            `/user/${userId}`,
            undefined,
            adminToken
        );

        assert.equal(result.status, 204);
    });

    const login = await request("POST", "/login", {
        username,
        password
    });

    assert.equal(login.status, 200);

    const token = login.data.access_token;

    const category = await request(
        "POST",
        "/category",
        { name: "Concurrency Test Category" },
        token
    );

    assert.equal(category.status, 201);

    const categoryId = category.data.id;

    const topUps = await Promise.all([
        request("POST", `/account/${userId}/top-up`, {
            amount: 60
        }, token),
        request("POST", `/account/${userId}/top-up`, {
            amount: 40
        }, token)
    ]);

    assert.deepEqual(
        topUps.map(result => result.status),
        [200, 200]
    );

    const initialAccount = await request(
        "GET",
        `/account/${userId}`,
        undefined,
        token
    );

    assert.equal(initialAccount.status, 200);
    assert.equal(initialAccount.data.balance, 100);

    const expense = {
        user_id: userId,
        category_id: categoryId,
        amount: 80
    };

    const expenses = await Promise.all([
        request("POST", "/record", expense, token),
        request("POST", "/record", expense, token)
    ]);

    assert.deepEqual(
        expenses.map(result => result.status).sort((a, b) => a - b),
        [201, 400]
    );

    const rejected = expenses.find(result => result.status === 400);

    assert.equal(rejected.data.error, "insufficient_funds");

    const account = await request(
        "GET",
        `/account/${userId}`,
        undefined,
        token
    );

    assert.equal(account.status, 200);
    assert.equal(account.data.balance, 20);

    const records = await request(
        "GET",
        `/record?user_id=${userId}`,
        undefined,
        token
    );

    assert.equal(records.status, 200);
    assert.equal(records.data.length, 1);
    assert.equal(records.data[0].amount, 80);
});
