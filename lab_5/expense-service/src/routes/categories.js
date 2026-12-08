const express = require("express");
const { Op } = require("sequelize");
const sequelize = require("../database");
const { Account, Category, Record } = require("../models");
const { ApiError } = require("../middleware/errorHandler");
const authorize = require("../middleware/authorize");
const { idParamSchema, nameBodySchema, validate } = require("../schemas");
const { categoryDto } = require("../dto");

function createCategoriesRouter(authenticate) {
    const router = express.Router();

    router.get("/category", authenticate, async (req, res) => {
        const where = req.auth.role === "user"
            ? {
                [Op.or]: [
                    { user_id: null },
                    { user_id: req.auth.userId }
                ]
            }
            : {};

        const categories = await Category.findAll({
            where,
            order: [["id", "ASC"]]
        });

        res.status(200).json(categories.map(categoryDto));
    });

    router.post(
        "/category",
        authenticate,
        authorize("user", "admin"),
        async (req, res) => {
            const { name } = validate(nameBodySchema, req.body);

            const category = await sequelize.transaction(async transaction => {
                const account = await Account.findOne({
                    where: { user_id: req.auth.userId },
                    attributes: ["id"],
                    transaction,
                    lock: transaction.LOCK.KEY_SHARE
                });

                if (!account) {
                    throw new ApiError(
                        404,
                        "not_found",
                        "Account not found"
                    );
                }

                return Category.create({
                    name,
                    user_id: req.auth.userId
                }, { transaction });
            });

            res.status(201).json(categoryDto(category));
        }
    );

    router.post(
        "/category/global",
        authenticate,
        authorize("admin"),
        async (req, res) => {
            const { name } = validate(nameBodySchema, req.body);

            const category = await Category.create({
                name,
                user_id: null
            });

            res.status(201).json(categoryDto(category));
        }
    );

    router.delete(
        "/category/:category_id",
        authenticate,
        authorize("user", "admin"),
        async (req, res) => {
            const categoryId = validate(
                idParamSchema,
                req.params.category_id,
                "Invalid category ID"
            );

            await sequelize.transaction(async transaction => {
                const category = await Category.findByPk(categoryId, {
                    transaction,
                    lock: transaction.LOCK.UPDATE
                });

                if (!category) {
                    throw new ApiError(
                        404,
                        "not_found",
                        "Category not found"
                    );
                }

                if (req.auth.role === "user") {
                    if (category.user_id === null) {
                        throw new ApiError(
                            403,
                            "forbidden",
                            "Global categories can only be deleted by administrators"
                        );
                    }

                    if (category.user_id !== req.auth.userId) {
                        throw new ApiError(
                            404,
                            "not_found",
                            "Category not found"
                        );
                    }
                }

                const record = await Record.findOne({
                    where: { category_id: categoryId },
                    attributes: ["id"],
                    transaction
                });

                if (record) {
                    throw new ApiError(
                        409,
                        "conflict",
                        "Category contains financial records"
                    );
                }

                await category.destroy({ transaction });
            });

            res.status(204).end();
        }
    );

    return router;
}

module.exports = createCategoriesRouter;
