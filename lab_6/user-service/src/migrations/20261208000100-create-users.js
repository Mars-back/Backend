module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.createTable("users", {
                id: {
                    type: Sequelize.INTEGER,
                    primaryKey: true,
                    autoIncrement: true,
                    allowNull: false
                },
                name: {
                    type: Sequelize.STRING(100),
                    allowNull: false
                },
                username: {
                    type: Sequelize.STRING(100),
                    allowNull: false,
                    unique: true
                },
                password_hash: {
                    type: Sequelize.STRING(255),
                    allowNull: false
                },
                role: {
                    type: Sequelize.STRING(20),
                    allowNull: false,
                    defaultValue: "user"
                },
                token_version: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    defaultValue: 0
                }
            }, { transaction });

            await queryInterface.sequelize.query(
                "ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('user', 'auditor', 'admin'))",
                { transaction }
            );

            await queryInterface.sequelize.query(
                "ALTER TABLE users ADD CONSTRAINT users_token_version_check CHECK (token_version >= 0)",
                { transaction }
            );
        });
    },

    async down(queryInterface) {
        await queryInterface.dropTable("users");
    }
};
