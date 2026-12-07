const jwt = require("jsonwebtoken");
const { User } = require("../models");
const { verifyAccessToken } = require("./token");

async function resolveIdentity(token) {
    let identity;

    try {
        identity = verifyAccessToken(token);
    } catch (error) {
        if (error instanceof jwt.JsonWebTokenError) {
            return null;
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
        return null;
    }

    return {
        userId: user.id,
        role: user.role,
        tokenVersion: user.token_version
    };
}

module.exports = resolveIdentity;
