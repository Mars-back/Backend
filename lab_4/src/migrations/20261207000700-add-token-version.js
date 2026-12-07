module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.addColumn("users", "token_version", {
                type: Sequelize.INTEGER,
                allowNull: false,
                defaultValue: 0
            }, { transaction });

            await queryInterface.sequelize.query(
                "ALTER TABLE users ADD CONSTRAINT users_token_version_check CHECK (token_version >= 0)",
                { transaction }
            );
        });
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.removeConstraint(
                "users",
                "users_token_version_check",
                { transaction }
            );

            await queryInterface.removeColumn(
                "users",
                "token_version",
                { transaction }
            );
        });
    }
};
