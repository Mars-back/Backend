const grpc = require("@grpc/grpc-js");
const { ApiError } = require("./errorHandler");

function unauthorized(res) {
    res.set("WWW-Authenticate", "Bearer");

    return new ApiError(
        401,
        "unauthorized",
        "Invalid or missing access token"
    );
}

function mapAuthError(error, res) {
    switch (error?.code) {
    case grpc.status.UNAUTHENTICATED:
        return unauthorized(res);

    case grpc.status.PERMISSION_DENIED:
        return new ApiError(
            403,
            "forbidden",
            "Access denied"
        );

    case grpc.status.UNAVAILABLE:
        return new ApiError(
            503,
            "service_unavailable",
            "Authentication service unavailable"
        );

    case grpc.status.DEADLINE_EXCEEDED:
        return new ApiError(
            504,
            "gateway_timeout",
            "Authentication service timeout"
        );

    default:
        return new ApiError(
            502,
            "bad_gateway",
            "Authentication service error"
        );
    }
}

function createAuthenticate(validateToken) {
    return async function authenticate(req, res, next) {
        const authorization = req.get("Authorization");
        const match = authorization?.match(/^Bearer ([^\s,]+)$/i);

        if (!match || req.headersDistinct?.authorization?.length > 1) {
            throw unauthorized(res);
        }

        try {
            req.auth = await validateToken(match[1]);
        } catch (error) {
            throw mapAuthError(error, res);
        }

        next();
    };
}

async function verifyTargetUser(req, res, userId, checkUser) {
    if (req.auth.userId === userId) {
        return;
    }

    if (req.auth.role !== "admin") {
        throw new ApiError(
            404,
            "not_found",
            "User not found"
        );
    }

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

module.exports = createAuthenticate;
module.exports.verifyTargetUser = verifyTargetUser;
