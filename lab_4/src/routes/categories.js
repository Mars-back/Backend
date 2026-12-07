const express = require("express");
const { Category } = require("../models");
const { ApiError } = require("../middleware/errorHandler");
const { idParamSchema, nameBodySchema, validate } = require("../schemas");
const { categoryDto } = require("../dto");

const router = express.Router();

router.get("/category", async (req, res) => {
    const categories = await Category.findAll({
        order: [["id", "ASC"]]
    });

    res.status(200).json(categories.map(categoryDto));
});

router.post("/category", async (req, res) => {
    const data = validate(nameBodySchema, req.body);

    const category = await Category.create(data);

    res.status(201).json(categoryDto(category));
});

router.delete("/category/:category_id", async (req, res) => {
    const categoryId = validate(
        idParamSchema,
        req.params.category_id,
        "Invalid category ID"
    );

    const deleted = await Category.destroy({
        where: { id: categoryId }
    });

    if (!deleted) {
        throw new ApiError(404, "not_found", "Category not found");
    }

    res.status(204).end();
});

module.exports = router;