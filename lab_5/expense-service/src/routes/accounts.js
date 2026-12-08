const express = require("express");
const authorize = require("../middleware/authorize");
const { ensureAccount, topUp } = require("../services/finance");
const { mapAuthError } = require("../middleware/authenticate");
const { Account } = require("../models");
const { ApiError } = require("../middleware/errorHandler");
const { idParamSchema, validate } = require("../schemas");
const { accountDto } = require("../dto");

function checkAccountAccess(auth, userId) {
    if (auth.role === "user" && auth.userId !== userId) {
        throw new ApiError(
            404,
            "not_found",
            "Account not found"
        );
    }
}

function createAccountsRouter(authenticate, checkUser) {
    const router = express.Router();

    router.put(
        "/account/me",
        authenticate,
        authorize("user", "admin"),
        async (req, res) => {
            const { account, created } = await ensureAccount(
                req.auth.userId
            );

            res.status(created ? 201 : 200).json(account);
        }
    );

    router.get(
        "/account/:user_id",
        authenticate,
        async (req, res) => {
            const userId = validate(
                idParamSchema,
                req.params.user_id,
                "Invalid user ID"
            );

            checkAccountAccess(req.auth, userId);

            const account = await Account.findOne({
                where: { user_id: userId }
            });

            if (!account) {
                throw new ApiError(
                    404,
                    "not_found",
                    "Account not found"
                );
            }

            res.status(200).json(accountDto(account));
        }
    );

    router.post(
        "/account/:user_id/top-up",
        authenticate,
        authorize("user", "admin"),
        async (req, res) => {
            const userId = validate(
                idParamSchema,
                req.params.user_id,
                "Invalid user ID"
            );

            checkAccountAccess(req.auth, userId);

            if (req.auth.userId !== userId) {
                const token = req.get("Authorization").slice(7);

                let exists;

                try {
                    exists = await checkUser(token, userId);
                } catch (error) {
                    throw mapAuthError(error, res);
                }

                if (!exists) {
                    throw new ApiError(
                        404,
                        "not_found",
                        "User not found"
                    );
                }
            }

            const account = await topUp(userId, req.body);

            res.status(200).json(account);
        }
    );

    return router;
}

module.exports = createAccountsRouter;
