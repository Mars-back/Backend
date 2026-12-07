const { ApiError } = require("./errorHandler");
const resolveIdentity = require("../security/identity");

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

    const identity = await resolveIdentity(match[1]);

    if (!identity) {
        throw unauthorized(res);
    }

    req.auth = identity;

    next();
}

module.exports = authenticate;
