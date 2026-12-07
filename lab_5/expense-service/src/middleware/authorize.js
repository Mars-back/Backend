const { ApiError } = require("./errorHandler");

function authorize(...allowedRoles) {
    return (req, res, next) => {
        if (!req.auth) {
            throw new ApiError(
                401,
                "unauthorized",
                "Authentication required"
            );
        }

        if (!allowedRoles.includes(req.auth.role)) {
            throw new ApiError(
                403,
                "forbidden",
                "Access denied: insufficient privileges"
            );
        }

        next();
    };
}

module.exports = authorize;
