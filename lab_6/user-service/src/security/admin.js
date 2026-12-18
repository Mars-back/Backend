const sequelize = require("../database");
const { User } = require("../models");
const { ApiError } = require("../middleware/errorHandler");

async function lockAdminManagement(transaction) {
    await sequelize.query(
        "SELECT pg_advisory_xact_lock(404001)",
        { transaction }
    );
}

async function ensureAdminRemains(user, transaction) {
    if (user.role !== "admin") {
        return;
    }

    const count = await User.count({
        where: { role: "admin" },
        transaction
    });

    if (count <= 1) {
        throw new ApiError(
            409,
            "conflict",
            "At least one administrator must remain"
        );
    }
}

module.exports = {
    lockAdminManagement,
    ensureAdminRemains
};
