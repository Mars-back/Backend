const express = require("express");
const { UniqueConstraintError } = require("sequelize");
const sequelize = require("../database");
const { User, Account } = require("../models");
const { ApiError } = require("../middleware/errorHandler");
const {
    registerSchema,
    loginSchema,
    validate
} = require("../schemas");
const { userDto } = require("../dto");
const {
    hashPassword,
    verifyPassword
} = require("../security/password");
const { createAccessToken } = require("../security/token");

const router = express.Router();

router.post("/register", async (req, res) => {
    const data = validate(registerSchema, req.body);

    const passwordHash = await hashPassword(data.password);

    const user = await sequelize.transaction(async transaction => {
        let createdUser;

        try {
            createdUser = await User.create({
                name: data.name,
                username: data.username,
                password_hash: passwordHash,
                role: "user"
            }, { transaction });
        } catch (error) {
            if (error instanceof UniqueConstraintError) {
                throw new ApiError(
                    409,
                    "conflict",
                    "Username already exists"
                );
            }

            throw error;
        }

        await Account.create({
            user_id: createdUser.id,
            balance: 0
        }, { transaction });

        return userDto(createdUser);
    });

    res.location(`/user/${user.id}`).status(201).json(user);
});

router.post("/login", async (req, res) => {
    const data = validate(loginSchema, req.body);

    const user = await User.unscoped().findOne({
        where: {
            username: data.username
        },
        attributes: [
            "id",
            "role",
            "password_hash",
            "token_version"
        ]
    });

    if (!user) {
        await hashPassword(data.password);

        throw new ApiError(
            401,
            "unauthorized",
            "Invalid username or password"
        );
    }

    const validPassword = await verifyPassword(
        data.password,
        user.password_hash
    );

    if (!validPassword) {
        throw new ApiError(
            401,
            "unauthorized",
            "Invalid username or password"
        );
    }

    const token = createAccessToken(user);

    res.set("Cache-Control", "no-store");

    res.status(200).json({
        access_token: token,
        token_type: "Bearer"
    });
});

module.exports = router;
