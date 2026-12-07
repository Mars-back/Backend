const express = require("express");
const sequelize = require("../database");
const { Account } = require("../models");
const { ApiError } = require("../middleware/errorHandler");
const { idParamSchema, topUpSchema, validate } = require("../schemas");
const { accountDto } = require("../dto");

const router = express.Router();

router.get("/account/:user_id", async (req, res) => {
    const userId = validate(
        idParamSchema,
        req.params.user_id,
        "Invalid user ID"
    );

    const account = await Account.findOne({
        where: { user_id: userId }
    });

    if (!account) {
        throw new ApiError(404, "not_found", "Account not found");
    }

    res.status(200).json(accountDto(account));
});

router.post("/account/:user_id/top-up", async (req, res) => {
    const userId = validate(
        idParamSchema,
        req.params.user_id,
        "Invalid user ID"
    );

    const { amount } = validate(topUpSchema, req.body);

    const result = await sequelize.transaction(async transaction => {
        const account = await Account.findOne({
            where: { user_id: userId },
            transaction,
            lock: transaction.LOCK.UPDATE
        });

        if (!account) {
            throw new ApiError(404, "not_found", "Account not found");
        }

        const balanceCents = Math.round(Number(account.balance) * 100);
        const amountCents = Math.round(amount * 100);
        const newBalance = balanceCents + amountCents;

        if (newBalance > 999999999999) {
            throw new ApiError(400, "invalid_request", "Balance limit exceeded");
        }

        await account.update({
            balance: (newBalance / 100).toFixed(2)
        }, { transaction });

        return accountDto(account);
    });

    res.status(200).json(result);
});

module.exports = router;