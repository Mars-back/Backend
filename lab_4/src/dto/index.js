const { z } = require("zod");
const {
    idSchema,
    nameSchema,
    usernameSchema,
    roleSchema,
    amountSchema,
    balanceSchema
} = require("../schemas");

const userSchema = z.object({
    id: idSchema,
    name: nameSchema,
    username: usernameSchema,
    role: roleSchema
});

const categorySchema = z.object({
    id: idSchema,
    name: nameSchema,
    user_id: idSchema.nullable()
});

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
    return userSchema.parse({
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role
    });
}

function categoryDto(category) {
    return categorySchema.parse({
        id: category.id,
        name: category.name,
        user_id: category.user_id
    });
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
