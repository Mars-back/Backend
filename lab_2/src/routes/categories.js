const express = require("express");
const { categories, records, getNextId } = require("../store");

const router = express.Router();

router.get("/category", (req, res) => {
    res.status(200).json(categories);
});

router.post("/category", (req, res) => {
    const name = req.body?.name;

    if (typeof name !== "string" || name.trim() === "") {
        return res.status(400).json({
            error: "invalid_request",
            message: "Name must be a non-empty string"
        });
    }

    const category = {
        id: getNextId("categories"),
        name: name.trim()
    };

    categories.push(category);

    res.status(201).json(category);
});

router.delete("/category/:category_id", (req, res) => {
    const categoryId = Number(req.params.category_id);

    if (!Number.isSafeInteger(categoryId) || categoryId <= 0) {
        return res.status(400).json({
            error: "invalid_request",
            message: "Invalid category ID"
        });
    }

    const index = categories.findIndex(
        category => category.id === categoryId
    );

    if (index === -1) {
        return res.status(404).json({
            error: "not_found",
            message: "Category not found"
        });
    }

    categories.splice(index, 1);

    for (let i = records.length - 1; i >= 0; i--) {
        if (records[i].category_id === categoryId) {
            records.splice(i, 1);
        }
    }

    res.status(204).end();
});

module.exports = router;
