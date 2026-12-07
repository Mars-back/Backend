const grpc = require("@grpc/grpc-js");
const AuthService = require("./contract");

const address = process.env.USER_GRPC_ADDRESS ||
    "user-service:50051";

const client = new AuthService(
    address,
    grpc.credentials.createInsecure()
);

function validateToken(token) {
    const metadata = new grpc.Metadata();

    metadata.set("authorization", `Bearer ${token}`);

    return new Promise((resolve, reject) => {
        client.validateToken(
            { token },
            metadata,
            { deadline: new Date(Date.now() + 3000) },
            (error, response) => {
                if (error) {
                    reject(error);
                    return;
                }

                if (!response.is_valid) {
                    reject(Object.assign(
                        new Error("Invalid access token"),
                        { code: grpc.status.UNAUTHENTICATED }
                    ));
                    return;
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
                    reject(Object.assign(
                        new Error("Invalid authentication response"),
                        { code: grpc.status.INTERNAL }
                    ));
                    return;
                }

                resolve({
                    userId,
                    role: roles[0]
                });
            }
        );
    });
}

function closeAuthClient() {
    client.close();
}

module.exports = {
    validateToken,
    closeAuthClient
};
