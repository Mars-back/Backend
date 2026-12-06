const express = require("express");
const { users, categories, records, getNextId } = require("../store");

const router = express.Router();

function isValidId(id) {
    return Number.isSafeInteger(id) && id > 0;
}

router.post("/record", (req, res) => {
    const { user_id, category_id, amount } = req.body ?? {};

    if (!isValidId(user_id) || !isValidId(category_id)) {
        return res.status(400).json({
            error: "invalid_request",
            message: "Invalid user_id or category_id"
        });
    }

    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({
            error: "invalid_request",
            message: "Amount must be a positive number"
        });
    }

    if (!users.some(user => user.id === user_id)) {
        return res.status(404).json({
            error: "not_found",
            message: "User not found"
        });
    }

    if (!categories.some(category => category.id === category_id)) {
        return res.status(404).json({
            error: "not_found",
            message: "Category not found"
        });
    }

    const record = {
        id: getNextId("records"),
        user_id,
        category_id,
        created_at: new Date().toISOString(),
        amount
    };

    records.push(record);

    res.location(`/record/${record.id}`).status(201).json(record);
});

router.get("/record", (req, res) => {
    const { user_id, category_id } = req.query;

    if (user_id === undefined && category_id === undefined) {
        return res.status(400).json({
            error: "invalid_request",
            message: "At least one query parameter ('user_id' or 'category_id') is required for filtration"
        });
    }

    const userId = Number(user_id);
    const categoryId = Number(category_id);

    if (
        (user_id !== undefined &&
            (typeof user_id !== "string" || !isValidId(userId))) ||
        (category_id !== undefined &&
            (typeof category_id !== "string" || !isValidId(categoryId)))
    ) {
        return res.status(400).json({
            error: "invalid_request",
            message: "Invalid query parameters"
        });
    }

    const filteredRecords = records.filter(record => {
        const matchesUser =
            user_id === undefined || record.user_id === userId;

        const matchesCategory =
            category_id === undefined || record.category_id === categoryId;

        return matchesUser && matchesCategory;
    });

    res.status(200).json(filteredRecords);
});

router.get("/record/:record_id", (req, res) => {
    const recordId = Number(req.params.record_id);

    if (!isValidId(recordId)) {
        return res.status(400).json({
            error: "invalid_request",
            message: "Invalid record ID"
        });
    }

    const record = records.find(record => record.id === recordId);

    if (!record) {
        return res.status(404).json({
            error: "not_found",
            message: "Record not found"
        });
    }

    res.status(200).json(record);
});

router.delete("/record/:record_id", (req, res) => {
    const recordId = Number(req.params.record_id);

    if (!isValidId(recordId)) {
        return res.status(400).json({
            error: "invalid_request",
            message: "Invalid record ID"
        });
    }

    const index = records.findIndex(record => record.id === recordId);

    if (index === -1) {
        return res.status(404).json({
            error: "not_found",
            message: "Record not found"
        });
    }

    records.splice(index, 1);

    res.status(204).end();
});

module.exports = router;
