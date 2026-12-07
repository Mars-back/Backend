const Account = require("./Account");
const Category = require("./Category");
const Record = require("./Record");

Account.hasMany(Category, {
    foreignKey: "user_id",
    sourceKey: "user_id",
    onDelete: "CASCADE"
});

Category.belongsTo(Account, {
    foreignKey: "user_id",
    targetKey: "user_id",
    onDelete: "CASCADE"
});

Account.hasMany(Record, {
    foreignKey: "user_id",
    sourceKey: "user_id",
    onDelete: "CASCADE"
});

Record.belongsTo(Account, {
    foreignKey: "user_id",
    targetKey: "user_id",
    onDelete: "CASCADE"
});

Category.hasMany(Record, {
    foreignKey: "category_id",
    onDelete: "CASCADE"
});

Record.belongsTo(Category, {
    foreignKey: "category_id",
    onDelete: "CASCADE"
});

module.exports = {
    Account,
    Category,
    Record
};
