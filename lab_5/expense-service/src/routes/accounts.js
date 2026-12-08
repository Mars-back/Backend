const express = require("express");
const authorize = require("../middleware/authorize");
const { ensureAccount } = require("../services/finance");

function createAccountsRouter(authenticate) {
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

    return router;
}

module.exports = createAccountsRouter;
