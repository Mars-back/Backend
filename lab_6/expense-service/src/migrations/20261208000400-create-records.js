module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.createTable("records", {
                id: {
                    type: Sequelize.INTEGER,
                    primaryKey: true,
                    autoIncrement: true,
                    allowNull: false
                },
                user_id: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    references: {
                        model: "accounts",
                        key: "user_id"
                    },
                    onUpdate: "CASCADE",
                    onDelete: "CASCADE"
                },
                category_id: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    references: {
                        model: "categories",
                        key: "id"
                    },
                    onUpdate: "CASCADE",
                    onDelete: "CASCADE"
                },
                created_at: {
                    type: Sequelize.DATE,
                    allowNull: false,
                    defaultValue: Sequelize.literal("CURRENT_TIMESTAMP")
                },
                amount: {
                    type: Sequelize.DECIMAL(12, 2),
                    allowNull: false
                }
            }, { transaction });

            await queryInterface.sequelize.query(
                "ALTER TABLE records ADD CONSTRAINT records_amount_check CHECK (amount BETWEEN 0.01 AND 9999999999.99)",
                { transaction }
            );

            await queryInterface.addIndex(
                "records",
                ["user_id"],
                {
                    name: "records_user_id_idx",
                    transaction
                }
            );

            await queryInterface.addIndex(
                "records",
                ["category_id"],
                {
                    name: "records_category_id_idx",
                    transaction
                }
            );
        });
    },

    async down(queryInterface) {
        await queryInterface.dropTable("records");
    }
};
