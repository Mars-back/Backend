module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.addColumn("users", "username", {
                type: Sequelize.STRING(100),
                allowNull: false,
                unique: true
            }, { transaction });

            await queryInterface.addColumn("users", "password_hash", {
                type: Sequelize.STRING(255),
                allowNull: false
            }, { transaction });

            await queryInterface.addColumn("users", "role", {
                type: Sequelize.STRING(20),
                allowNull: false,
                defaultValue: "user"
            }, { transaction });

            await queryInterface.sequelize.query(
                "ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('user', 'auditor', 'admin'))",
                { transaction }
            );
        });
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.removeConstraint(
                "users",
                "users_role_check",
                { transaction }
            );

            await queryInterface.removeColumn(
                "users",
                "role",
                { transaction }
            );

            await queryInterface.removeColumn(
                "users",
                "password_hash",
                { transaction }
            );

            await queryInterface.removeColumn(
                "users",
                "username",
                { transaction }
            );
        });
    }
};
