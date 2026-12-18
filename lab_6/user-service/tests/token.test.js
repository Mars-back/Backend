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
    role: "user",
    token_version: 2
};

function signToken(payload, options = {}) {
    return jwt.sign(payload, config.secret, {
        algorithm: "HS256",
        subject: "1",
        issuer: config.issuer,
        audience: config.audience,
        expiresIn: 900,
        ...options
    });
}

test("Missing JWT secret is rejected", () => {
    assert.throws(() => getAuthConfig({}), /JWT_SECRET_KEY/);
});

test("Invalid token lifetime is rejected", () => {
    assert.throws(() => getAuthConfig({
        JWT_SECRET_KEY: randomBytes(32).toString("hex"),
        JWT_EXPIRES_IN: "0"
    }), /JWT_EXPIRES_IN/);
});

test("Access token contains user identity, role and version", () => {
    const token = createAccessToken(user, config);
    const result = verifyAccessToken(token, config);

    assert.deepEqual(result, {
        userId: 1,
        role: "user",
        tokenVersion: 2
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
    const token = signToken({
        roles: ["superuser"],
        token_version: 0
    });

    assert.throws(
        () => verifyAccessToken(token, config),
        /Invalid token claims/
    );
});

test("Token without expiration is rejected", () => {
    const token = jwt.sign({
        roles: ["user"],
        token_version: 0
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
    const token = signToken({
        roles: ["user"],
        token_version: 0
    }, { algorithm: "HS384" });

    assert.throws(
        () => verifyAccessToken(token, config),
        /invalid algorithm/
    );
});

test("Token without version is rejected", () => {
    const token = signToken({ roles: ["user"] });

    assert.throws(
        () => verifyAccessToken(token, config),
        /Invalid token claims/
    );
});

test("Invalid token versions are rejected", () => {
    for (const version of [-1, 1.5, "1", null, 2147483648]) {
        const token = signToken({
            roles: ["user"],
            token_version: version
        });

        assert.throws(
            () => verifyAccessToken(token, config),
            /Invalid token claims/
        );

        assert.throws(
            () => createAccessToken({ ...user, token_version: version }, config),
            /Invalid user identity/
        );
    }
});

test("Initial token version zero is accepted", () => {
    const token = createAccessToken({ ...user, token_version: 0 }, config);

    assert.equal(verifyAccessToken(token, config).tokenVersion, 0);
});
