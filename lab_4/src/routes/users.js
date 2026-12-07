const express = require("express");
const { User } = require("../models");
const { ApiError } = require("../middleware/errorHandler");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const {
    idParamSchema,
    roleBodySchema,
    validate
} = require("../schemas");
const { userDto } = require("../dto");

const router = express.Router();

router.get(
    "/users",
    authenticate,
    authorize("auditor", "admin"),
    async (req, res) => {
        const users = await User.findAll({
            order: [["id", "ASC"]]
        });

        res.status(200).json(users.map(userDto));
    }
);

router.get("/user/:user_id", authenticate, async (req, res) => {
    const userId = validate(
        idParamSchema,
        req.params.user_id,
        "Invalid user ID"
    );

    if (
        req.auth.role === "user" &&
        req.auth.userId !== userId
    ) {
        throw new ApiError(404, "not_found", "User not found");
    }

    const user = await User.findByPk(userId);

    if (!user) {
        throw new ApiError(404, "not_found", "User not found");
    }

    res.status(200).json(userDto(user));
});

router.patch(
    "/user/:user_id/role",
    authenticate,
    authorize("admin"),
    async (req, res) => {
        const userId = validate(
            idParamSchema,
            req.params.user_id,
            "Invalid user ID"
        );

        const { role } = validate(
            roleBodySchema,
            req.body
        );

        const user = await User.findByPk(userId);

        if (!user) {
            throw new ApiError(404, "not_found", "User not found");
        }

        await user.update({ role });

        res.status(200).json(userDto(user));
    }
);

router.delete(
    "/user/:user_id",
    authenticate,
    authorize("admin"),
    async (req, res) => {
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
    }
);

module.exports = router;
