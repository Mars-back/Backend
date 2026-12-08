const test = require("node:test");
const assert = require("node:assert/strict");
const { randomInt } = require("node:crypto");

const sequelize = require("../src/database");
const { Account, Category, Record } = require("../src/models");
const { ensureAccount, topUp, createRecord, deleteRecord } = require("../src/services/finance");

test("Financial operations preserve balance and data integrity", async t => {
    const userId = randomInt(1000000000, 2000000000);

    t.after(async () => {
        await sequelize.close();
    });

    const results = await Promise.allSettled([
        ensureAccount(userId),
        ensureAccount(userId)
    ]);

    const created = results.find(
        result => result.status === "fulfilled" && result.value.created
    );

    if (!created) {
        const failed = results.find(
            result => result.status === "rejected"
        );

        if (failed) {
            throw failed.reason;
        }

        throw new Error("Test account already exists");
    }

    const accountId = created.value.account.id;

    try {
        const account = await Account.findByPk(accountId);

        await t.test("Concurrent account creation is idempotent", async () => {
            assert.equal(results[0].status, "fulfilled");
            assert.equal(results[1].status, "fulfilled");

            const [first, second] = results.map(result => result.value);

            assert.notEqual(first.created, second.created);
            assert.deepEqual(first.account, second.account);

            const count = await Account.count({
                where: { user_id: userId }
            });

            assert.equal(count, 1);
        });

        await t.test("Invalid account owner ID is rejected", async () => {
            await assert.rejects(
                () => ensureAccount(0),
                {
                    status: 400,
                    code: "invalid_request"
                }
            );
        });

        const category = await Category.create({
            name: "Integration test category",
            user_id: userId
        });

        await t.test("Account starts with zero balance", async () => {
            assert.equal(Number(account.balance), 0);
        });

        await t.test("Account can be topped up", async () => {
            const result = await topUp(userId, {
                amount: 100
            });

            assert.equal(result.balance, 100);
        });

        await t.test("Existing account preserves its balance", async () => {
            const result = await ensureAccount(userId);

            assert.equal(result.created, false);
            assert.equal(result.account.id, account.id);
            assert.equal(result.account.balance, 100);
        });

        await t.test("Invalid amount is rejected", async () => {
            await assert.rejects(
                () => topUp(userId, { amount: 0.001 }),
                {
                    status: 400,
                    code: "invalid_request"
                }
            );
        });

        await t.test("Record creation deducts the amount", async () => {
            const record = await createRecord({
                user_id: userId,
                category_id: category.id,
                amount: 60
            });

            assert.equal(record.amount, 60);

            await account.reload();

            assert.equal(Number(account.balance), 40);
        });

        await t.test("Concurrent expenses cannot overspend", async () => {
            const input = {
                user_id: userId,
                category_id: category.id,
                amount: 30
            };

            const results = await Promise.allSettled([
                createRecord(input),
                createRecord(input)
            ]);

            const fulfilled = results.filter(
                result => result.status === "fulfilled"
            );

            const rejected = results.filter(
                result => result.status === "rejected"
            );

            assert.equal(fulfilled.length, 1);
            assert.equal(rejected.length, 1);

            assert.equal(
                rejected[0].reason.code,
                "insufficient_funds"
            );

            await account.reload();

            assert.equal(Number(account.balance), 10);
        });

        await t.test("Rejected expense leaves no record", async () => {
            const records = await Record.findAll({
                where: { user_id: userId }
            });

            assert.equal(records.length, 2);

            const totalCents = records.reduce(
                (sum, record) => {
                    return sum + Math.round(Number(record.amount) * 100);
                },
                0
            );

            assert.equal(totalCents, 9000);
        });

        await t.test("Database rejects negative balance", async () => {
            await assert.rejects(
                () => Account.update(
                    { balance: "-1.00" },
                    {
                        where: { id: account.id },
                        validate: false
                    }
                ),
                {
                    name: "SequelizeDatabaseError"
                }
            );

            await account.reload();

            assert.equal(Number(account.balance), 10);
        });

        await t.test("Deleting an expense restores balance only once", async () => {
            const record = await Record.findOne({
                where: {
                    user_id: userId,
                    amount: "60.00"
                }
            });

            assert.ok(record);

            await deleteRecord(record.id, userId);

            await account.reload();

            assert.equal(Number(account.balance), 70);
            assert.equal(await Record.findByPk(record.id), null);

            await assert.rejects(
                () => deleteRecord(record.id, userId),
                {
                    status: 404,
                    code: "not_found"
                }
            );

            await account.reload();

            assert.equal(Number(account.balance), 70);
        });

        await t.test("Concurrent deletion cannot refund twice", async () => {
            const record = await Record.findOne({
                where: {
                    user_id: userId,
                    amount: "30.00"
                }
            });

            assert.ok(record);

            const results = await Promise.allSettled([
                deleteRecord(record.id, userId),
                deleteRecord(record.id, userId)
            ]);

            const fulfilled = results.filter(
                result => result.status === "fulfilled"
            );

            const rejected = results.filter(
                result => result.status === "rejected"
            );

            assert.equal(fulfilled.length, 1);
            assert.equal(rejected.length, 1);
            assert.equal(rejected[0].reason.status, 404);
            assert.equal(rejected[0].reason.code, "not_found");

            await account.reload();

            assert.equal(Number(account.balance), 100);

            const count = await Record.count({
                where: { user_id: userId }
            });

            assert.equal(count, 0);
        });

        await t.test("Refund exceeding balance limit preserves expense", async () => {
            const record = await createRecord({
                user_id: userId,
                category_id: category.id,
                amount: 0.01
            });

            const result = await topUp(userId, {
                amount: 9999999900
            });

            assert.equal(result.balance, 9999999999.99);

            await assert.rejects(
                () => deleteRecord(record.id, userId),
                {
                    status: 409,
                    code: "conflict"
                }
            );

            await account.reload();

            assert.equal(Number(account.balance), 9999999999.99);
            assert.ok(await Record.findByPk(record.id));
        });

    } finally {
        await Account.destroy({
            where: { id: accountId }
        });
    }
});
