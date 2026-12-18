module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.createTable("categories", {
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
                user_id: {
                    type: Sequelize.INTEGER,
                    allowNull: true,
                    references: {
                        model: "accounts",
                        key: "user_id"
                    },
                    onUpdate: "CASCADE",
                    onDelete: "CASCADE"
                }
            }, { transaction });

            await queryInterface.addIndex(
                "categories",
                ["user_id"],
                {
                    name: "categories_user_id_idx",
                    transaction
                }
            );
        });
    },

    async down(queryInterface) {
        await queryInterface.dropTable("categories");
    }
};
