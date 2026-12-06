const { z } = require("zod");
const {
    idSchema,
    nameSchema,
    amountSchema,
    balanceSchema
} = require("../schemas");

const userSchema = z.object({
    id: idSchema,
    name: nameSchema
});

const categorySchema = userSchema;

const recordSchema = z.object({
    id: idSchema,
    user_id: idSchema,
    category_id: idSchema,
    created_at: z.iso.datetime(),
    amount: amountSchema
});

const accountSchema = z.object({
    id: idSchema,
    user_id: idSchema,
    balance: balanceSchema
});

function userDto(user) {
    return userSchema.parse(user.get({ plain: true }));
}

function categoryDto(category) {
    return categorySchema.parse(category.get({ plain: true }));
}

function recordDto(record) {
    return recordSchema.parse({
        id: record.id,
        user_id: record.user_id,
        category_id: record.category_id,
        created_at: record.created_at.toISOString(),
        amount: Number(record.amount)
    });
}

function accountDto(account) {
    return accountSchema.parse({
        id: account.id,
        user_id: account.user_id,
        balance: Number(account.balance)
    });
}

module.exports = {
    userDto,
    categoryDto,
    recordDto,
    accountDto
};