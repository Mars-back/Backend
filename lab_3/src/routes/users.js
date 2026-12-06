const express = require("express");
const sequelize = require("../database");
const { User, Account } = require("../models");
const { ApiError } = require("../middleware/errorHandler");
const { idParamSchema, nameBodySchema, validate } = require("../schemas");
const { userDto } = require("../dto");

const router = express.Router();

router.get("/users", async (req, res) => {
    const users = await User.findAll({
        order: [["id", "ASC"]]
    });

    res.status(200).json(users.map(userDto));
});

router.get("/user/:user_id", async (req, res) => {
    const userId = validate(
        idParamSchema,
        req.params.user_id,
        "Invalid user ID"
    );

    const user = await User.findByPk(userId);

    if (!user) {
        throw new ApiError(404, "not_found", "User not found");
    }

    res.status(200).json(userDto(user));
});

router.post("/user", async (req, res) => {
    const data = validate(nameBodySchema, req.body);

    const user = await sequelize.transaction(async transaction => {
        const createdUser = await User.create(data, {
            transaction
        });

        await Account.create({
            user_id: createdUser.id,
            balance: 0
        }, { transaction });

        return userDto(createdUser);
    });

    res.location(`/user/${user.id}`).status(201).json(user);
});

router.delete("/user/:user_id", async (req, res) => {
    const userId = validate(
        idParamSchema,
        req.params.user_id,
        "Invalid user ID"
    );

    const deleted = await User.destroy({
        where: { id: userId }
    });

    if (!deleted) {
        throw new ApiError(404, "not_found", "User not found");
    }

    res.status(204).end();
});

module.exports = router;