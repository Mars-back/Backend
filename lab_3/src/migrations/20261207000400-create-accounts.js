module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.sequelize.transaction(async (transaction) => {
            await queryInterface.createTable("accounts", {
                id: {
                    type: Sequelize.INTEGER,
                    primaryKey: true,
                    autoIncrement: true,
                    allowNull: false
                },
                user_id: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    unique: true,
                    references: {
                        model: "users",
                        key: "id"
                    },
                    onUpdate: "CASCADE",
                    onDelete: "CASCADE"
                },
                balance: {
                    type: Sequelize.DECIMAL(12, 2),
                    allowNull: false,
                    defaultValue: 0
                }
            }, { transaction });

            await queryInterface.sequelize.query(
                "ALTER TABLE accounts ADD CONSTRAINT accounts_balance_check CHECK (balance BETWEEN 0 AND 9999999999.99)",
                { transaction }
            );
        });
    },

    async down(queryInterface) {
        await queryInterface.dropTable("accounts");
    }
};