const { requireRole } = require("../middleware/authorize");
const { verifyTargetUser } = require("../middleware/authenticate");
const { recordBodySchema, validate } = require("../schemas");
const { createRecord } = require("./finance");

async function createAuthorizedRecord(req, res, input, checkUser) {
    requireRole(req.auth, "user", "admin");

    const data = validate(recordBodySchema, input);

    await verifyTargetUser(
        req,
        res,
        data.user_id,
        checkUser
    );

    return createRecord(data);
}

module.exports = {
    createAuthorizedRecord
};
