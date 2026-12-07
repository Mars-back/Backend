const test = require("node:test");
const assert = require("node:assert/strict");

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:8083";

async function request(method, path, body) {
    const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
            "Content-Type": "application/json"
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(10000)
    });

    return {
        status: response.status,
        data: response.status === 204 ? null : await response.json()
    };
}

test("Concurrent account transactions", async (t) => {
    const user = await request("POST", "/user", {
        name: "Concurrency Test User"
    });

    assert.equal(user.status, 201);

    const userId = user.data.id;

    t.after(async () => {
        const result = await request("DELETE", `/user/${userId}`);
        assert.equal(result.status, 204);
    });

    const category = await request("POST", "/category", {
        name: "Concurrency Test Category"
    });

    assert.equal(category.status, 201);

    const categoryId = category.data.id;

    t.after(async () => {
        const result = await request("DELETE", `/category/${categoryId}`);
        assert.equal(result.status, 204);
    });

    const topUps = await Promise.all([
        request("POST", `/account/${userId}/top-up`, {
            amount: 60
        }),
        request("POST", `/account/${userId}/top-up`, {
            amount: 40
        })
    ]);

    assert.deepEqual(
        topUps.map(result => result.status),
        [200, 200]
    );

    const initialAccount = await request("GET", `/account/${userId}`);

    assert.equal(initialAccount.status, 200);
    assert.equal(initialAccount.data.balance, 100);

    const expense = {
        user_id: userId,
        category_id: categoryId,
        amount: 80
    };

    const expenses = await Promise.all([
        request("POST", "/record", expense),
        request("POST", "/record", expense)
    ]);

    assert.deepEqual(
        expenses.map(result => result.status).sort((a, b) => a - b),
        [201, 400]
    );

    const rejected = expenses.find(result => result.status === 400);

    assert.equal(rejected.data.error, "insufficient_funds");

    const account = await request("GET", `/account/${userId}`);

    assert.equal(account.status, 200);
    assert.equal(account.data.balance, 20);

    const records = await request("GET", `/record?user_id=${userId}`);

    assert.equal(records.status, 200);
    assert.equal(records.data.length, 1);
    assert.equal(records.data[0].amount, 80);
});