const express = require("express");
const sequelize = require("../database");
const { User } = require("../models");
const { ApiError } = require("../middleware/errorHandler");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const {
    lockAdminManagement,
    ensureAdminRemains
} = require("../security/admin");
const {
    idParamSchema,
    roleBodySchema,
    validate
} = require("../schemas");
const { userDto } = require("../dto");

const router = express.Router();

async function withAdminMutation(req, res, operation) {
    return sequelize.transaction(async transaction => {
        await lockAdminManagement(transaction);

        const actor = await User.findByPk(req.auth.userId, {
            attributes: ["id", "role", "token_version"],
            transaction
        });

        if (
            !actor ||
            actor.role !== "admin" ||
            actor.token_version !== req.auth.tokenVersion
        ) {
            res.set("WWW-Authenticate", "Bearer");

            throw new ApiError(
                401,
                "unauthorized",
                "Invalid or missing access token"
            );
        }

        return operation(transaction);
    });
}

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

        const { role } = validate(roleBodySchema, req.body);

        const result = await withAdminMutation(req, res, async transaction => {
            const user = await User.findByPk(userId, {
                transaction,
                lock: transaction.LOCK.UPDATE
            });

            if (!user) {
                throw new ApiError(404, "not_found", "User not found");
            }

            if (user.role !== role) {
                await ensureAdminRemains(user, transaction);

                await user.update({
                    role,
                    token_version: user.token_version + 1
                }, { transaction });
            }

            return userDto(user);
        });

        res.status(200).json(result);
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

        await withAdminMutation(req, res, async transaction => {
            const user = await User.findByPk(userId, {
                transaction,
                lock: transaction.LOCK.UPDATE
            });

            if (!user) {
                throw new ApiError(404, "not_found", "User not found");
            }

            await ensureAdminRemains(user, transaction);
            await user.destroy({ transaction });
        });

        res.status(204).end();
    }
);

module.exports = router;
