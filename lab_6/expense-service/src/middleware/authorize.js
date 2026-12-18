const { ApiError } = require("./errorHandler");

function requireRole(auth, ...allowedRoles) {
    if (!auth) {
        throw new ApiError(
            401,
            "unauthorized",
            "Authentication required"
        );
    }

    if (!allowedRoles.includes(auth.role)) {
        throw new ApiError(
            403,
            "forbidden",
            "Access denied: insufficient privileges"
        );
    }
}

function authorize(...allowedRoles) {
    return (req, res, next) => {
        requireRole(req.auth, ...allowedRoles);

        next();
    };
}

module.exports = authorize;
module.exports.requireRole = requireRole;
