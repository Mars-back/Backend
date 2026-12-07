const test = require("node:test");
const assert = require("node:assert/strict");
const { randomInt } = require("node:crypto");

const sequelize = require("../src/database");
const { Account, Category, Record } = require("../src/models");
const { topUp, createRecord } = require("../src/services/finance");

test("Financial operations preserve balance and data integrity", async t => {
    const userId = randomInt(1000000000, 2000000000);

    t.after(async () => {
        await sequelize.close();
    });

    const account = await Account.create({
        user_id: userId,
        balance: "0.00"
    });

    try {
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
    } finally {
        await Account.destroy({
            where: { id: account.id }
        });
    }
});
