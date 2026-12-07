const { z } = require("zod");
const {
    idSchema,
    nameSchema,
    usernameSchema,
    roleSchema
} = require("../schemas");

const userSchema = z.object({
    id: idSchema,
    name: nameSchema,
    username: usernameSchema,
    role: roleSchema
});

function userDto(user) {
    return userSchema.parse({
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role
    });
}

module.exports = {
    userDto
};
