const express = require("express");
const { users, records, getNextId } = require("../store");

const router = express.Router();

router.get("/users", (req, res) => {
    res.status(200).json(users);
});

router.get("/user/:user_id", (req, res) => {
    const userId = Number(req.params.user_id);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
        return res.status(400).json({
            error: "invalid_request",
            message: "Invalid user ID"
        });
    }

    const user = users.find(user => user.id === userId);

    if (!user) {
        return res.status(404).json({
            error: "not_found",
            message: "User not found"
        });
    }

    res.status(200).json(user);
});

router.post("/user", (req, res) => {
    const name = req.body?.name;

    if (typeof name !== "string" || name.trim() === "") {
        return res.status(400).json({
            error: "invalid_request",
            message: "Name must be a non-empty string"
        });
    }

    const user = {
        id: getNextId("users"),
        name: name.trim()
    };

    users.push(user);

    res.location(`/user/${user.id}`).status(201).json(user);
});

router.delete("/user/:user_id", (req, res) => {
    const userId = Number(req.params.user_id);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
        return res.status(400).json({
            error: "invalid_request",
            message: "Invalid user ID"
        });
    }

    const index = users.findIndex(user => user.id === userId);

    if (index === -1) {
        return res.status(404).json({
            error: "not_found",
            message: "User not found"
        });
    }

    users.splice(index, 1);

    for (let i = records.length - 1; i >= 0; i--) {
        if (records[i].user_id === userId) {
            records.splice(i, 1);
        }
    }

    res.status(204).end();
});

module.exports = router;
