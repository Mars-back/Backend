const { log } = require("../telemetry");

class RpcError extends Error {
    constructor(code, message, data) {
        super(message);

        this.code = code;
        this.data = data;
    }
}

function isRequest(request) {
    if (
        request === null ||
        typeof request !== "object" ||
        Array.isArray(request)
    ) {
        return false;
    }

    if (
        request.jsonrpc !== "2.0" ||
        typeof request.method !== "string"
    ) {
        return false;
    }

    if (
        Object.hasOwn(request, "params") &&
        (
            request.params === null ||
            typeof request.params !== "object"
        )
    ) {
        return false;
    }

    if (Object.hasOwn(request, "id")) {
        const id = request.id;

        return (
            id === null ||
            typeof id === "string" ||
            Number.isFinite(id)
        );
    }

    return true;
}

function errorResponse(id, code, message, data) {
    return {
        jsonrpc: "2.0",
        error: {
            code,
            message,
            ...(data !== undefined ? { data } : {})
        },
        id
    };
}

async function processRequest(request, invoke) {
    if (!isRequest(request)) {
        return errorResponse(
            null,
            -32600,
            "Invalid Request"
        );
    }

    const notification = !Object.hasOwn(request, "id");

    try {
        const result = await invoke(
            request.method,
            request.params
        );

        if (notification) {
            return undefined;
        }

        return {
            jsonrpc: "2.0",
            result: result === undefined ? null : result,
            id: request.id
        };
    } catch (error) {
        if (!(error instanceof RpcError)) {
            log("error", "RPC method failed", { error: error?.name });
        }

        if (notification) {
            return undefined;
        }

        if (error instanceof RpcError) {
            return errorResponse(
                request.id,
                error.code,
                error.message,
                error.data
            );
        }

        return errorResponse(
            request.id,
            -32603,
            "Internal error"
        );
    }
}

async function processPayload(payload, invoke) {
    if (!Array.isArray(payload)) {
        return processRequest(payload, invoke);
    }

    if (payload.length === 0) {
        return errorResponse(
            null,
            -32600,
            "Invalid Request"
        );
    }

    const responses = [];

    for (const request of payload) {
        const response = await processRequest(request, invoke);

        if (response !== undefined) {
            responses.push(response);
        }
    }

    return responses.length > 0 ? responses : undefined;
}

module.exports = {
    RpcError,
    errorResponse,
    processRequest,
    processPayload
};
