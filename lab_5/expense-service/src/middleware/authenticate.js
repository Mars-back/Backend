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
            switch (error?.code) {
            case grpc.status.UNAUTHENTICATED:
                throw unauthorized(res);

            case grpc.status.PERMISSION_DENIED:
                throw new ApiError(
                    403,
                    "forbidden",
                    "Access denied"
                );

            case grpc.status.UNAVAILABLE:
                throw new ApiError(
                    503,
                    "service_unavailable",
                    "Authentication service unavailable"
                );

            case grpc.status.DEADLINE_EXCEEDED:
                throw new ApiError(
                    504,
                    "gateway_timeout",
                    "Authentication service timeout"
                );

            default:
                throw new ApiError(
                    502,
                    "bad_gateway",
                    "Authentication service error"
                );
            }
        }

        next();
    };
}

module.exports = createAuthenticate;
