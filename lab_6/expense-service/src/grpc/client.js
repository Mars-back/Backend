const grpc = require("@grpc/grpc-js");
const AuthService = require("./contract");

const address = process.env.USER_GRPC_ADDRESS ||
    "user-service:50051";

const client = new AuthService(
    address,
    grpc.credentials.createInsecure()
);

function callAuth(method, request, token) {
    const metadata = new grpc.Metadata();

    metadata.set("authorization", `Bearer ${token}`);

    return new Promise((resolve, reject) => {
        client[method](
            request,
            metadata,
            { deadline: new Date(Date.now() + 3000) },
            (error, response) => {
                if (error) {
                    reject(error);
                    return;
                }

                resolve(response);
            }
        );
    });
}

async function validateToken(token) {
    const response = await callAuth(
        "validateToken",
        { token },
        token
    );

    if (!response.is_valid) {
        throw Object.assign(
            new Error("Invalid access token"),
            { code: grpc.status.UNAUTHENTICATED }
        );
    }

    const userId = Number(response.user_id);
    const roles = response.roles;

    if (
        !/^[1-9]\d*$/.test(response.user_id) ||
        !Number.isInteger(userId) ||
        userId > 2147483647 ||
        !Array.isArray(roles) ||
        roles.length !== 1 ||
        !["user", "auditor", "admin"].includes(roles[0])
    ) {
        throw Object.assign(
            new Error("Invalid authentication response"),
            { code: grpc.status.INTERNAL }
        );
    }

    return {
        userId,
        role: roles[0]
    };
}

async function checkUser(token, userId) {
    if (
        !Number.isInteger(userId) ||
        userId <= 0 ||
        userId > 2147483647
    ) {
        throw Object.assign(
            new Error("Invalid user ID"),
            { code: grpc.status.INVALID_ARGUMENT }
        );
    }

    const response = await callAuth(
        "checkUser",
        { user_id: userId },
        token
    );

    if (typeof response.exists !== "boolean") {
        throw Object.assign(
            new Error("Invalid user lookup response"),
            { code: grpc.status.INTERNAL }
        );
    }

    return response.exists;
}

function closeAuthClient() {
    client.close();
}

module.exports = {
    validateToken,
    checkUser,
    closeAuthClient
};
