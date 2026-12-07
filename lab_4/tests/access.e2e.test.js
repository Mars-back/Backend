const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const {
    request,
    expectStatus,
    login,
    getAdminToken,
    registerUser
} = require("./helpers/api");

test("Role-based access control", async (t) => {
    const adminToken = await getAdminToken();

    const first = await registerUser(t, adminToken, "First Test User");
    const second = await registerUser(t, adminToken, "Second Test User");
    const auditor = await registerUser(t, adminToken, "Test Auditor");

    const firstToken = await login(first.username, first.password);
    const secondToken = await login(second.username, second.password);
    const oldAuditorToken = await login(auditor.username, auditor.password);

    let auditorToken;
    let globalCategory;
    let firstCategory;
    let secondCategory;
    let firstRecord;
    let secondRecord;

    await t.test("Only administrators can change user roles", async () => {
        await expectStatus(
            403,
            "PATCH",
            `/user/${first.id}/role`,
            { role: "admin" },
            firstToken
        );

        const updated = await expectStatus(
            200,
            "PATCH",
            `/user/${auditor.id}/role`,
            { role: "auditor" },
            adminToken
        );

        assert.equal(updated.role, "auditor");

        await expectStatus(
            401,
            "GET",
            `/user/${auditor.id}`,
            undefined,
            oldAuditorToken
        );

        auditorToken = await login(auditor.username, auditor.password);

        await expectStatus(
            403,
            "PATCH",
            `/user/${auditor.id}/role`,
            { role: "admin" },
            auditorToken
        );

        await expectStatus(
            400,
            "PATCH",
            `/user/${first.id}/role`,
            { role: "superuser" },
            adminToken
        );
    });

    await t.test("User profiles are protected by role and ownership", async () => {
        await expectStatus(
            200,
            "GET",
            `/user/${first.id}`,
            undefined,
            firstToken
        );

        await expectStatus(
            404,
            "GET",
            `/user/${second.id}`,
            undefined,
            firstToken
        );

        await expectStatus(
            403,
            "GET",
            "/users",
            undefined,
            firstToken
        );

        for (const token of [auditorToken, adminToken]) {
            const users = await expectStatus(
                200,
                "GET",
                "/users",
                undefined,
                token
            );

            assert.ok(users.some(user => user.id === first.id));
            assert.ok(users.some(user => user.id === second.id));

            assert.ok(users.every(user =>
                !Object.hasOwn(user, "password_hash") &&
                !Object.hasOwn(user, "password")
            ));
        }

        await expectStatus(
            403,
            "DELETE",
            `/user/${second.id}`,
            undefined,
            auditorToken
        );

        await expectStatus(
            403,
            "DELETE",
            `/user/${second.id}`,
            undefined,
            firstToken
        );
    });

    await t.test("Global and personal categories are isolated", async () => {
        globalCategory = await expectStatus(
            201,
            "POST",
            "/category/global",
            { name: `Global ${randomUUID()}` },
            adminToken
        );

        t.after(async () => {
            const result = await request(
                "DELETE",
                `/category/${globalCategory.id}`,
                undefined,
                adminToken
            );

            assert.ok([204, 404].includes(result.status));
        });

        firstCategory = await expectStatus(
            201,
            "POST",
            "/category",
            { name: "First Personal Category" },
            firstToken
        );

        secondCategory = await expectStatus(
            201,
            "POST",
            "/category",
            { name: "Second Personal Category" },
            secondToken
        );

        assert.equal(globalCategory.user_id, null);
        assert.equal(firstCategory.user_id, first.id);
        assert.equal(secondCategory.user_id, second.id);

        const categories = await expectStatus(
            200,
            "GET",
            "/category",
            undefined,
            firstToken
        );

        const ids = categories.map(category => category.id);

        assert.ok(ids.includes(globalCategory.id));
        assert.ok(ids.includes(firstCategory.id));
        assert.ok(!ids.includes(secondCategory.id));

        for (const token of [auditorToken, adminToken]) {
            const all = await expectStatus(
                200,
                "GET",
                "/category",
                undefined,
                token
            );

            assert.ok(all.some(category => category.id === firstCategory.id));
            assert.ok(all.some(category => category.id === secondCategory.id));
            assert.ok(all.some(category => category.id === globalCategory.id));
        }

        await expectStatus(
            403,
            "POST",
            "/category/global",
            { name: "Forbidden Global Category" },
            firstToken
        );

        await expectStatus(
            404,
            "DELETE",
            `/category/${secondCategory.id}`,
            undefined,
            firstToken
        );

        await expectStatus(
            403,
            "DELETE",
            `/category/${globalCategory.id}`,
            undefined,
            firstToken
        );
    });

    await t.test("Users can manage their own accounts and expenses", async () => {
        const firstAccount = await expectStatus(
            200,
            "POST",
            `/account/${first.id}/top-up`,
            { amount: 100 },
            firstToken
        );

        const secondAccount = await expectStatus(
            200,
            "POST",
            `/account/${second.id}/top-up`,
            { amount: 200 },
            secondToken
        );

        assert.equal(firstAccount.balance, 100);
        assert.equal(secondAccount.balance, 200);

        firstRecord = await expectStatus(
            201,
            "POST",
            "/record",
            {
                user_id: first.id,
                category_id: globalCategory.id,
                amount: 25
            },
            firstToken
        );

        secondRecord = await expectStatus(
            201,
            "POST",
            "/record",
            {
                user_id: second.id,
                category_id: globalCategory.id,
                amount: 40
            },
            secondToken
        );

        assert.equal(firstRecord.user_id, first.id);
        assert.equal(secondRecord.user_id, second.id);

        const account = await expectStatus(
            200,
            "GET",
            `/account/${first.id}`,
            undefined,
            firstToken
        );

        assert.equal(account.balance, 75);
    });

    await t.test("Foreign financial data cannot be accessed or modified", async () => {
        await expectStatus(
            404,
            "GET",
            `/account/${second.id}`,
            undefined,
            firstToken
        );

        await expectStatus(
            404,
            "POST",
            `/account/${second.id}/top-up`,
            { amount: 100 },
            firstToken
        );

        await expectStatus(
            404,
            "GET",
            `/record/${secondRecord.id}`,
            undefined,
            firstToken
        );

        await expectStatus(
            404,
            "DELETE",
            `/record/${secondRecord.id}`,
            undefined,
            firstToken
        );

        await expectStatus(
            404,
            "POST",
            "/record",
            {
                user_id: second.id,
                category_id: globalCategory.id,
                amount: 10
            },
            firstToken
        );

        await expectStatus(
            404,
            "POST",
            "/record",
            {
                user_id: first.id,
                category_id: secondCategory.id,
                amount: 10
            },
            firstToken
        );

        await expectStatus(
            404,
            "GET",
            `/record?user_id=${second.id}`,
            undefined,
            firstToken
        );
    });

    await t.test("Record filtration respects ownership", async () => {
        const own = await expectStatus(
            200,
            "GET",
            `/record?category_id=${globalCategory.id}`,
            undefined,
            firstToken
        );

        assert.deepEqual(
            own.map(record => record.id),
            [firstRecord.id]
        );

        const foreign = await expectStatus(
            200,
            "GET",
            `/record?user_id=${second.id}`,
            undefined,
            auditorToken
        );

        assert.deepEqual(
            foreign.map(record => record.id),
            [secondRecord.id]
        );

        await expectStatus(
            400,
            "GET",
            "/record",
            undefined,
            firstToken
        );
    });

    await t.test("Auditor has read-only access", async () => {
        await expectStatus(
            200,
            "GET",
            `/account/${first.id}`,
            undefined,
            auditorToken
        );

        await expectStatus(
            200,
            "GET",
            `/record/${secondRecord.id}`,
            undefined,
            auditorToken
        );

        const operations = [
            ["POST", "/category", { name: "Forbidden" }],
            ["POST", "/category/global", { name: "Forbidden" }],
            ["DELETE", `/category/${firstCategory.id}`],
            ["DELETE", `/category/${globalCategory.id}`],
            ["POST", `/account/${first.id}/top-up`, { amount: 100 }],
            ["DELETE", `/record/${firstRecord.id}`],
            ["POST", "/record", {
                user_id: first.id,
                category_id: globalCategory.id,
                amount: 10
            }]
        ];

        for (const [method, path, body] of operations) {
            await expectStatus(
                403,
                method,
                path,
                body,
                auditorToken
            );
        }
    });

    await t.test("Rejected operations do not change balances", async () => {
        const insufficient = await expectStatus(
            400,
            "POST",
            "/record",
            {
                user_id: first.id,
                category_id: firstCategory.id,
                amount: 1000
            },
            firstToken
        );

        assert.equal(insufficient.error, "insufficient_funds");

        const firstAccount = await expectStatus(
            200,
            "GET",
            `/account/${first.id}`,
            undefined,
            firstToken
        );

        const secondAccount = await expectStatus(
            200,
            "GET",
            `/account/${second.id}`,
            undefined,
            secondToken
        );

        assert.equal(firstAccount.balance, 75);
        assert.equal(secondAccount.balance, 160);

        const records = await expectStatus(
            200,
            "GET",
            `/record?category_id=${globalCategory.id}`,
            undefined,
            adminToken
        );

        assert.deepEqual(
            records.map(record => record.id).sort((a, b) => a - b),
            [firstRecord.id, secondRecord.id].sort((a, b) => a - b)
        );
    });

    await t.test("Administrator can manage other users financial data", async () => {
        const account = await expectStatus(
            200,
            "POST",
            `/account/${second.id}/top-up`,
            { amount: 10 },
            adminToken
        );

        assert.equal(account.balance, 170);

        const record = await expectStatus(
            201,
            "POST",
            "/record",
            {
                user_id: second.id,
                category_id: secondCategory.id,
                amount: 10
            },
            adminToken
        );

        assert.equal(record.user_id, second.id);

        await expectStatus(
            204,
            "DELETE",
            `/record/${record.id}`,
            undefined,
            adminToken
        );

        const updated = await expectStatus(
            200,
            "GET",
            `/account/${second.id}`,
            undefined,
            adminToken
        );

        assert.equal(updated.balance, 160);
    });

    await t.test("Authorized users can delete permitted resources", async () => {
        await expectStatus(
            204,
            "DELETE",
            `/record/${firstRecord.id}`,
            undefined,
            firstToken
        );

        await expectStatus(
            204,
            "DELETE",
            `/category/${firstCategory.id}`,
            undefined,
            firstToken
        );

        await expectStatus(
            204,
            "DELETE",
            `/category/${globalCategory.id}`,
            undefined,
            adminToken
        );

        await expectStatus(
            404,
            "GET",
            `/record/${secondRecord.id}`,
            undefined,
            adminToken
        );
    });
});
