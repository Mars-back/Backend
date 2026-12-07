const express = require("express");
const { Op } = require("sequelize");
const { Category } = require("../models");
const { ApiError } = require("../middleware/errorHandler");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const {
    idParamSchema,
    nameBodySchema,
    validate
} = require("../schemas");
const { categoryDto } = require("../dto");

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
        const data = validate(nameBodySchema, req.body);

        const category = await Category.create({
            name: data.name,
            user_id: req.auth.userId
        });

        res.status(201).json(categoryDto(category));
    }
);

router.post(
    "/category/global",
    authenticate,
    authorize("admin"),
    async (req, res) => {
        const data = validate(nameBodySchema, req.body);

        const category = await Category.create({
            name: data.name,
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

        const category = await Category.findByPk(categoryId);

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

        const deleted = await Category.destroy({
            where: { id: categoryId }
        });

        if (!deleted) {
            throw new ApiError(
                404,
                "not_found",
                "Category not found"
            );
        }

        res.status(204).end();
    }
);

module.exports = router;
