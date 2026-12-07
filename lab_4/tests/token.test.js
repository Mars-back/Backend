const test = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const jwt = require("jsonwebtoken");
const { getAuthConfig } = require("../src/config/auth");
const {
    createAccessToken,
    verifyAccessToken
} = require("../src/security/token");

const config = getAuthConfig({
    JWT_SECRET_KEY: randomBytes(32).toString("hex"),
    JWT_EXPIRES_IN: "900"
});

const user = {
    id: 1,
    role: "user"
};

test("Missing JWT secret is rejected", () => {
    assert.throws(() => getAuthConfig({}), /JWT_SECRET_KEY/);
});

test("Invalid token lifetime is rejected", () => {
    assert.throws(() => getAuthConfig({
        JWT_SECRET_KEY: randomBytes(32).toString("hex"),
        JWT_EXPIRES_IN: "0"
    }), /JWT_EXPIRES_IN/);
});

test("Access token contains user identity and role", () => {
    const token = createAccessToken(user, config);
    const result = verifyAccessToken(token, config);

    assert.deepEqual(result, {
        userId: 1,
        role: "user"
    });
});

test("Token signed with a different secret is rejected", () => {
    const token = createAccessToken(user, config);

    assert.throws(() => verifyAccessToken(token, {
        ...config,
        secret: randomBytes(32)
    }), /invalid signature/);
});

test("Expired access token is rejected", () => {
    const token = createAccessToken(user, {
        ...config,
        expiresIn: -1
    });

    assert.throws(
        () => verifyAccessToken(token, config),
        /jwt expired/
    );
});

test("Token with an invalid role is rejected", () => {
    const token = jwt.sign({
        roles: ["superuser"]
    }, config.secret, {
        algorithm: "HS256",
        subject: "1",
        issuer: config.issuer,
        audience: config.audience,
        expiresIn: 900
    });

    assert.throws(
        () => verifyAccessToken(token, config),
        /Invalid token claims/
    );
});

test("Token without expiration is rejected", () => {
    const token = jwt.sign({
        roles: ["user"]
    }, config.secret, {
        algorithm: "HS256",
        subject: "1",
        issuer: config.issuer,
        audience: config.audience
    });

    assert.throws(
        () => verifyAccessToken(token, config),
        /Invalid token claims/
    );
});

test("Unsupported JWT algorithm is rejected", () => {
    const token = jwt.sign({
        roles: ["user"]
    }, config.secret, {
        algorithm: "HS384",
        subject: "1",
        issuer: config.issuer,
        audience: config.audience,
        expiresIn: 900
    });

    assert.throws(
        () => verifyAccessToken(token, config),
        /invalid algorithm/
    );
});
