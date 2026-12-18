const express = require("express");
const { ApiError } = require("../middleware/errorHandler");
const { processPayload, errorResponse } = require("../rpc/protocol");
const { createRpcInvoker } = require("../rpc/methods");

const MAX_BATCH_SIZE = 20;

function parseRpcBody(req, res, next) {
    if (req.is("application/json") === false) {
        throw new ApiError(
            415,
            "invalid_request",
            "Content-Type must be application/json"
        );
    }

    try {
        req.body = JSON.parse(req.body ?? "");
    } catch {
        return res.status(400).json(
            errorResponse(null, -32700, "Parse error")
        );
    }

    if (
        Array.isArray(req.body) &&
        req.body.length > MAX_BATCH_SIZE
    ) {
        throw new ApiError(
            413,
            "invalid_request",
            `Batch cannot exceed ${MAX_BATCH_SIZE} requests`
        );
    }

    next();
}

function createRpcRouter(authenticate, checkUser) {
    const router = express.Router();

    router.post(
        "/rpc",
        express.text({
            type: "application/json",
            limit: "100kb"
        }),
        parseRpcBody,
        authenticate,
        async (req, res) => {
            const invoke = createRpcInvoker(
                req,
                res,
                checkUser
            );

            const response = await processPayload(
                req.body,
                invoke
            );

            if (response === undefined) {
                return res.status(204).end();
            }

            res.status(200).json(response);
        }
    );

    return router;
}

module.exports = createRpcRouter;
