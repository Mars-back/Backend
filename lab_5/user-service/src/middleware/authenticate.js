const jwt = require("jsonwebtoken");
const { User } = require("../models");
const { ApiError } = require("./errorHandler");
const { verifyAccessToken } = require("../security/token");

function unauthorized(res) {
    res.set("WWW-Authenticate", "Bearer");

    return new ApiError(
        401,
        "unauthorized",
        "Invalid or missing access token"
    );
}

async function authenticate(req, res, next) {
    const authorization = req.get("Authorization");

    const match = authorization?.match(/^Bearer ([^\s]+)$/i);

    if (!match) {
        throw unauthorized(res);
    }

    let identity;

    try {
        identity = verifyAccessToken(match[1]);
    } catch (error) {
        if (error instanceof jwt.JsonWebTokenError) {
            throw unauthorized(res);
        }

        throw error;
    }

    const user = await User.findByPk(identity.userId, {
        attributes: ["id", "role", "token_version"]
    });

    if (
        !user ||
        user.role !== identity.role ||
        user.token_version !== identity.tokenVersion
    ) {
        throw unauthorized(res);
    }

    req.auth = {
        userId: user.id,
        role: user.role,
        tokenVersion: user.token_version
    };

    next();
}

module.exports = authenticate;
