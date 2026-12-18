const { log } = require("../telemetry");

class ApiError extends Error {
    constructor(status, code, message, details) {
        super(message);

        this.status = status;
        this.code = code;
        this.details = details;
    }
}

function notFound(req, res) {
    res.status(404).json({
        error: "not_found",
        message: "Route not found"
    });
}

function errorHandler(err, req, res, next) {
    if (res.headersSent) {
        return next(err);
    }

    if (err instanceof ApiError) {
        return res.status(err.status).json({
            error: err.code,
            message: err.message,
            ...(err.details ? { details: err.details } : {})
        });
    }

    if (err.type === "entity.parse.failed") {
        return res.status(400).json({
            error: "invalid_request",
            message: "Invalid JSON"
        });
    }

    if (Number.isInteger(err.status) && err.status >= 400 && err.status < 500) {
        return res.status(err.status).json({
            error: "invalid_request",
            message: "Invalid request"
        });
    }

    log("error", "Unexpected API error", { error: err.name });

    res.status(500).json({
        error: "internal_error",
        message: "Internal server error"
    });
}

module.exports = {
    ApiError,
    notFound,
    errorHandler
};
