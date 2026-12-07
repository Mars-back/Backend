const grpc = require("@grpc/grpc-js");
const AuthService = require("./contract");
const resolveIdentity = require("../security/identity");

async function validateToken(call, callback) {
    const authorization = call.metadata.get("authorization");

    const match = authorization.length === 1 &&
        typeof authorization[0] === "string" &&
        authorization[0].match(/^Bearer ([^\s]+)$/i);

    if (!match) {
        return callback({
            code: grpc.status.UNAUTHENTICATED,
            message: "Invalid or missing access token"
        });
    }

    const token = match[1];

    if (call.request.token && call.request.token !== token) {
        return callback({
            code: grpc.status.UNAUTHENTICATED,
            message: "Access token mismatch"
        });
    }

    try {
        const identity = await resolveIdentity(token);

        if (!identity) {
            return callback({
                code: grpc.status.UNAUTHENTICATED,
                message: "Invalid or missing access token"
            });
        }

        callback(null, {
            is_valid: true,
            user_id: String(identity.userId),
            roles: [identity.role]
        });
    } catch (error) {
        console.error("gRPC authentication failed:", error.name);

        callback({
            code: grpc.status.INTERNAL,
            message: "Authentication service error"
        });
    }
}

function startGrpcServer() {
    const server = new grpc.Server();

    server.addService(AuthService.service, {
        validateToken
    });

    return new Promise((resolve, reject) => {
        server.bindAsync(
            "0.0.0.0:50051",
            grpc.ServerCredentials.createInsecure(),
            (error, port) => {
                if (error) {
                    reject(error);
                    return;
                }

                resolve(port);
            }
        );
    });
}

module.exports = startGrpcServer;
