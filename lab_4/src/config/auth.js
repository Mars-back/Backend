const ROLES = Object.freeze(["user", "auditor", "admin"]);

function getAuthConfig(env = process.env) {
    const secret = env.JWT_SECRET_KEY;
    const expiresIn = Number(env.JWT_EXPIRES_IN ?? 900);

    if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) {
        throw new Error("JWT_SECRET_KEY must contain 64 hexadecimal characters");
    }

    if (!Number.isInteger(expiresIn) || expiresIn < 1 || expiresIn > 3600) {
        throw new Error("JWT_EXPIRES_IN must be between 1 and 3600 seconds");
    }

    return {
        secret: Buffer.from(secret, "hex"),
        expiresIn,
        issuer: "backend-lab-4",
        audience: "expense-api"
    };
}

module.exports = {
    ROLES,
    getAuthConfig
};
