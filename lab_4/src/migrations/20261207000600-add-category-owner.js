module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.addColumn("categories", "user_id", {
                type: Sequelize.INTEGER,
                allowNull: true,
                references: {
                    model: "users",
                    key: "id"
                },
                onUpdate: "CASCADE",
                onDelete: "CASCADE"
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
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.removeIndex(
                "categories",
                "categories_user_id_idx",
                { transaction }
            );

            await queryInterface.removeColumn(
                "categories",
                "user_id",
                { transaction }
            );
        });
    }
};
