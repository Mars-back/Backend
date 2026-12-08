const { RpcError } = require("./protocol");
const { ApiError } = require("../middleware/errorHandler");
const { createAuthorizedRecord } = require("../services/recordOperations");

const ERROR_CODES = new Map([
    ["invalid_request", -32602],
    ["unauthorized", -32001],
    ["forbidden", -32003],
    ["not_found", -32004],
    ["conflict", -32009],
    ["insufficient_funds", -32010],
    ["bad_gateway", -32050],
    ["service_unavailable", -32050],
    ["gateway_timeout", -32050]
]);

function mapRpcError(error) {
    if (!(error instanceof ApiError)) {
        return error;
    }

    const code = ERROR_CODES.get(error.code);

    if (code === undefined) {
        return error;
    }

    return new RpcError(
        code,
        code === -32602 ? "Invalid params" : error.message,
        {
            code: error.code
        }
    );
}

function createRpcInvoker(req, res, checkUser, operation = createAuthorizedRecord) {
    return async function invoke(method, params) {
        if (method !== "create_record") {
            throw new RpcError(
                -32601,
                "Method not found"
            );
        }

        try {
            const record = await operation(
                req,
                res,
                params,
                checkUser
            );

            return {
                record_id: record.id,
                status: "created"
            };
        } catch (error) {
            throw mapRpcError(error);
        }
    };
}

module.exports = {
    createRpcInvoker
};
