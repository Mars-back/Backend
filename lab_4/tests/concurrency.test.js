const test = require("node:test");
const assert = require("node:assert/strict");
const {
    request,
    expectStatus,
    login,
    getAdminToken,
    registerUser
} = require("./helpers/api");

test("Concurrent account transactions", async (t) => {
    const adminToken = await getAdminToken();
    const user = await registerUser(t, adminToken, "Concurrency Test User");
    const userId = user.id;
    const token = await login(user.username, user.password);

    const category = await expectStatus(
        201,
        "POST",
        "/category",
        { name: "Concurrency Test Category" },
        token
    );

    const topUps = await Promise.all([
        request("POST", `/account/${userId}/top-up`, { amount: 60 }, token),
        request("POST", `/account/${userId}/top-up`, { amount: 40 }, token)
    ]);

    assert.deepEqual(topUps.map(result => result.status), [200, 200]);

    const initialAccount = await expectStatus(
        200,
        "GET",
        `/account/${userId}`,
        undefined,
        token
    );

    assert.equal(initialAccount.balance, 100);

    const expense = {
        user_id: userId,
        category_id: category.id,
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

    const account = await expectStatus(
        200,
        "GET",
        `/account/${userId}`,
        undefined,
        token
    );

    assert.equal(account.balance, 20);

    const records = await expectStatus(
        200,
        "GET",
        `/record?user_id=${userId}`,
        undefined,
        token
    );

    assert.equal(records.length, 1);
    assert.equal(records[0].amount, 80);
});
