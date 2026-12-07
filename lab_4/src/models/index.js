const User = require("./User");
const Category = require("./Category");
const Record = require("./Record");
const Account = require("./Account");

User.hasMany(Record, {
    foreignKey: "user_id",
    onDelete: "CASCADE"
});

Record.belongsTo(User, {
    foreignKey: "user_id",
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

User.hasOne(Account, {
    foreignKey: "user_id",
    onDelete: "CASCADE"
});

Account.belongsTo(User, {
    foreignKey: "user_id",
    onDelete: "CASCADE"
});

User.hasMany(Category, {
    foreignKey: "user_id",
    onDelete: "CASCADE"
});

Category.belongsTo(User, {
    foreignKey: "user_id",
    onDelete: "CASCADE"
});

module.exports = {
    User,
    Category,
    Record,
    Account
};
