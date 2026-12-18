const { count } = require("../telemetry");

const recordsCreated = count("app_expense_records_created");

const sequelize = require("../database");
const { Account, Category, Record } = require("../models");
const { ApiError } = require("../middleware/errorHandler");
const {
    idSchema,
    recordBodySchema,
    topUpSchema,
    validate
} = require("../schemas");
const { accountDto, recordDto } = require("../dto");

const MAX_BALANCE_CENTS = 999999999999;

async function ensureAccount(userId) {
    validate(idSchema, userId, "Invalid user ID");

    const [account, created] = await Account.findOrCreate({
        where: { user_id: userId },
        defaults: {
            balance: "0.00"
        }
    });

    return {
        account: accountDto(account),
        created
    };
}

async function lockAccount(userId, transaction) {
    const account = await Account.findOne({
        where: { user_id: userId },
        transaction,
        lock: transaction.LOCK.UPDATE
    });

    if (!account) {
        throw new ApiError(
            404,
            "not_found",
            "Account not found"
        );
    }

    return account;
}

async function topUp(userId, input) {
    validate(idSchema, userId, "Invalid user ID");

    const { amount } = validate(topUpSchema, input);

    return sequelize.transaction(async transaction => {
        const account = await lockAccount(userId, transaction);

        const balanceCents = Math.round(Number(account.balance) * 100);
        const amountCents = Math.round(amount * 100);
        const newBalance = balanceCents + amountCents;

        if (newBalance > MAX_BALANCE_CENTS) {
            throw new ApiError(
                400,
                "invalid_request",
                "Balance limit exceeded"
            );
        }

        await account.update({
            balance: (newBalance / 100).toFixed(2)
        }, { transaction });

        return accountDto(account);
    });
}

async function createRecord(input) {
    const data = validate(recordBodySchema, input);

    const result = await sequelize.transaction(async transaction => {
        const account = await lockAccount(
            data.user_id,
            transaction
        );

        const category = await Category.findByPk(
            data.category_id,
            {
                transaction,
                lock: transaction.LOCK.KEY_SHARE
            }
        );

        if (
            !category ||
            (
                category.user_id !== null &&
                category.user_id !== data.user_id
            )
        ) {
            throw new ApiError(
                404,
                "not_found",
                "Category not found"
            );
        }

        const balanceCents = Math.round(Number(account.balance) * 100);
        const amountCents = Math.round(data.amount * 100);

        if (amountCents > balanceCents) {
            throw new ApiError(
                400,
                "insufficient_funds",
                "Insufficient account balance"
            );
        }

        const newBalance = balanceCents - amountCents;

        await account.update({
            balance: (newBalance / 100).toFixed(2)
        }, { transaction });

        const record = await Record.create({
            ...data,
            amount: data.amount.toFixed(2)
        }, { transaction });

        return recordDto(record);
    });

    recordsCreated.add(1);
    return result;
}

async function deleteRecord(recordId, userId) {
    validate(idSchema, recordId, "Invalid record ID");
    validate(idSchema, userId, "Invalid user ID");

    return sequelize.transaction(async transaction => {
        const account = await lockAccount(userId, transaction);

        const record = await Record.findOne({
            where: {
                id: recordId,
                user_id: userId
            },
            transaction,
            lock: transaction.LOCK.UPDATE
        });

        if (!record) {
            throw new ApiError(
                404,
                "not_found",
                "Record not found"
            );
        }

        const balanceCents = Math.round(Number(account.balance) * 100);
        const amountCents = Math.round(Number(record.amount) * 100);
        const newBalance = balanceCents + amountCents;

        if (newBalance > MAX_BALANCE_CENTS) {
            throw new ApiError(
                409,
                "conflict",
                "Balance limit exceeded"
            );
        }

        await account.update({
            balance: (newBalance / 100).toFixed(2)
        }, { transaction });

        await record.destroy({ transaction });
    });
}

module.exports = {
    ensureAccount,
    topUp,
    createRecord,
    deleteRecord
};
