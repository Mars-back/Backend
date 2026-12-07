const jwt = require("jsonwebtoken");
const { ROLES, getAuthConfig } = require("../config/auth");

function isValidUserId(id) {
    return Number.isInteger(id) && id > 0 && id <= 2147483647;
}

function isValidTokenVersion(version) {
    return Number.isInteger(version) && version >= 0 && version <= 2147483647;
}

function createAccessToken(user, config = getAuthConfig()) {
    if (
        !isValidUserId(user.id) ||
        !ROLES.includes(user.role) ||
        !isValidTokenVersion(user.token_version)
    ) {
        throw new Error("Invalid user identity");
    }

    return jwt.sign({
        roles: [user.role],
        token_version: user.token_version
    }, config.secret, {
        algorithm: "HS256",
        subject: String(user.id),
        issuer: config.issuer,
        audience: config.audience,
        expiresIn: config.expiresIn
    });
}

function verifyAccessToken(token, config = getAuthConfig()) {
    const payload = jwt.verify(token, config.secret, {
        algorithms: ["HS256"],
        issuer: config.issuer,
        audience: config.audience
    });

    if (
        !payload ||
        typeof payload !== "object" ||
        typeof payload.sub !== "string" ||
        !/^[1-9]\d*$/.test(payload.sub) ||
        !isValidUserId(Number(payload.sub)) ||
        !Array.isArray(payload.roles) ||
        payload.roles.length !== 1 ||
        !ROLES.includes(payload.roles[0]) ||
        !isValidTokenVersion(payload.token_version) ||
        !Number.isInteger(payload.iat) ||
        !Number.isInteger(payload.exp) ||
        payload.exp <= payload.iat
    ) {
        throw new jwt.JsonWebTokenError("Invalid token claims");
    }

    return {
        userId: Number(payload.sub),
        role: payload.roles[0],
        tokenVersion: payload.token_version
    };
}

module.exports = {
    createAccessToken,
    verifyAccessToken
};
