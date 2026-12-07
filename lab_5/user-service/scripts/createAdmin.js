const sequelize = require("../src/database");
const { User } = require("../src/models");
const { usernameSchema, validate } = require("../src/schemas");
const { lockAdminManagement } = require("../src/security/admin");

async function createAdmin() {
    const username = validate(
        usernameSchema,
        process.argv[2],
        "Invalid username"
    );

    const user = await sequelize.transaction(async transaction => {
        await lockAdminManagement(transaction);

        const existingAdmin = await User.findOne({
            where: { role: "admin" },
            transaction
        });

        if (existingAdmin) {
            throw new Error("An administrator already exists");
        }

        const target = await User.findOne({
            where: { username },
            transaction,
            lock: transaction.LOCK.UPDATE
        });

        if (!target) {
            throw new Error("User not found");
        }

        await target.update({
            role: "admin",
            token_version: target.token_version + 1
        }, { transaction });

        return target;
    });

    console.log(`Administrator created: ${user.username}`);
}

async function main() {
    try {
        await createAdmin();
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    } finally {
        await sequelize.close();
    }
}

main();
