const express = require("express");
const authorize = require("../middleware/authorize");
const { verifyTargetUser } = require("../middleware/authenticate");
const { Category, Record } = require("../models");
const { ApiError } = require("../middleware/errorHandler");
const { idParamSchema, recordBodySchema, filterSchema, validate } = require("../schemas");
const { recordDto } = require("../dto");
const { createRecord, deleteRecord } = require("../services/finance");

function createRecordsRouter(authenticate, checkUser) {
    const router = express.Router();

    router.post(
        "/record",
        authenticate,
        authorize("user", "admin"),
        async (req, res) => {
            const data = validate(recordBodySchema, req.body);

            await verifyTargetUser(
                req,
                res,
                data.user_id,
                checkUser
            );

            const record = await createRecord(data);

            res.location(`/record/${record.id}`)
                .status(201)
                .json(record);
        }
    );

    router.get("/record", authenticate, async (req, res) => {
        const filters = validate(
            filterSchema,
            req.query,
            "Invalid query parameters"
        );

        if (
            filters.user_id === undefined &&
            filters.category_id === undefined
        ) {
            throw new ApiError(
                400,
                "invalid_request",
                "At least one query parameter is required"
            );
        }

        if (req.auth.role === "user") {
            if (
                filters.user_id !== undefined &&
                filters.user_id !== req.auth.userId
            ) {
                throw new ApiError(
                    404,
                    "not_found",
                    "User not found"
                );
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
            throw new ApiError(
                404,
                "not_found",
                "Record not found"
            );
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

            const record = await Record.findOne({
                where,
                attributes: ["id", "user_id"]
            });

            if (!record) {
                throw new ApiError(
                    404,
                    "not_found",
                    "Record not found"
                );
            }

            await verifyTargetUser(
                req,
                res,
                record.user_id,
                checkUser
            );

            await deleteRecord(record.id, record.user_id);

            res.status(204).end();
        }
    );

    return router;
}

module.exports = createRecordsRouter;
