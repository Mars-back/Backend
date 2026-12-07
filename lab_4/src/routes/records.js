const express = require("express");
const sequelize = require("../database");
const { User, Category, Record, Account } = require("../models");
const { ApiError } = require("../middleware/errorHandler");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const {
    idParamSchema,
    recordBodySchema,
    filterSchema,
    validate
} = require("../schemas");
const { recordDto } = require("../dto");

const router = express.Router();

router.post(
    "/record",
    authenticate,
    authorize("user", "admin"),
    async (req, res) => {
        const data = validate(recordBodySchema, req.body);

        if (
            req.auth.role === "user" &&
            req.auth.userId !== data.user_id
        ) {
            throw new ApiError(404, "not_found", "User not found");
        }

        const record = await sequelize.transaction(async transaction => {
            const user = await User.findByPk(data.user_id, {
                transaction,
                lock: transaction.LOCK.KEY_SHARE
            });

            if (!user) {
                throw new ApiError(404, "not_found", "User not found");
            }

            const category = await Category.findByPk(data.category_id, {
                transaction,
                lock: transaction.LOCK.KEY_SHARE
            });

            if (
                !category ||
                (
                    category.user_id !== null &&
                    category.user_id !== data.user_id
                )
            ) {
                throw new ApiError(404, "not_found", "Category not found");
            }

            const account = await Account.findOne({
                where: { user_id: data.user_id },
                transaction,
                lock: transaction.LOCK.UPDATE
            });

            if (!account) {
                throw new ApiError(404, "not_found", "Account not found");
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

            const createdRecord = await Record.create({
                ...data,
                amount: data.amount.toFixed(2)
            }, { transaction });

            return recordDto(createdRecord);
        });

        res.location(`/record/${record.id}`).status(201).json(record);
    }
);

router.get("/record", authenticate, async (req, res) => {
    const { user_id, category_id } = req.query;

    if (user_id === undefined && category_id === undefined) {
        throw new ApiError(
            400,
            "invalid_request",
            "At least one query parameter ('user_id' or 'category_id') is required for filtration"
        );
    }

    const filters = validate(
        filterSchema,
        req.query,
        "Invalid query parameters"
    );

    if (req.auth.role === "user") {
        if (
            filters.user_id !== undefined &&
            filters.user_id !== req.auth.userId
        ) {
            throw new ApiError(404, "not_found", "User not found");
        }

        filters.user_id = req.auth.userId;

        if (filters.category_id !== undefined) {
            const category = await Category.findByPk(
                filters.category_id
            );

            if (
                !category ||
                (
                    category.user_id !== null &&
                    category.user_id !== req.auth.userId
                )
            ) {
                throw new ApiError(
                    404,
                    "not_found",
                    "Category not found"
                );
            }
        }
    }

    const records = await Record.findAll({
        where: filters,
        order: [["id", "ASC"]]
    });

    res.status(200).json(records.map(recordDto));
});

router.get("/record/:record_id", authenticate, async (req, res) => {
    const recordId = validate(
        idParamSchema,
        req.params.record_id,
        "Invalid record ID"
    );

    const where = { id: recordId };

    if (req.auth.role === "user") {
        where.user_id = req.auth.userId;
    }

    const record = await Record.findOne({ where });

    if (!record) {
        throw new ApiError(404, "not_found", "Record not found");
    }

    res.status(200).json(recordDto(record));
});

router.delete(
    "/record/:record_id",
    authenticate,
    authorize("user", "admin"),
    async (req, res) => {
        const recordId = validate(
            idParamSchema,
            req.params.record_id,
            "Invalid record ID"
        );

        const where = { id: recordId };

        if (req.auth.role === "user") {
            where.user_id = req.auth.userId;
        }

        const deleted = await Record.destroy({ where });

        if (!deleted) {
            throw new ApiError(404, "not_found", "Record not found");
        }

        res.status(204).end();
    }
);

module.exports = router;
