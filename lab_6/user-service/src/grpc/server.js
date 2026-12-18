const { log } = require("../telemetry");

const grpc = require("@grpc/grpc-js");
const AuthService = require("./contract");
const { User } = require("../models");
const resolveIdentity = require("../security/identity");
const { ROLES } = require("../config/auth");
const createAuthorizationInterceptor = require("./interceptor");

function startGrpcServer() {
    const methodRoles = new Map([
        [AuthService.service.ValidateToken.path, ROLES],
        [AuthService.service.CheckUser.path, ["admin"]]
    ]);

    const { interceptor, getContext } =
        createAuthorizationInterceptor(
            methodRoles,
            resolveIdentity
        );

    const server = new grpc.Server({
        interceptors: [interceptor]
    });

    function validateToken(call, callback) {
        const context = getContext(call.metadata);

        if (!context) {
            return callback({
                code: grpc.status.INTERNAL,
                message: "Authentication context is missing"
            });
        }

        const { token, identity } = context;

        if (call.request.token && call.request.token !== token) {
            return callback({
                code: grpc.status.UNAUTHENTICATED,
                message: "Access token mismatch"
            });
        }

        log("info", "gRPC ValidateToken");
        callback(null, {
            is_valid: true,
            user_id: String(identity.userId),
            roles: [identity.role]
        });
    }

    async function checkUser(call, callback) {
        const context = getContext(call.metadata);

        if (!context) {
            return callback({
                code: grpc.status.INTERNAL,
                message: "Authentication context is missing"
            });
        }

        const userId = call.request.user_id;

        if (!Number.isInteger(userId) || userId <= 0) {
            return callback({
                code: grpc.status.INVALID_ARGUMENT,
                message: "Invalid user ID"
            });
        }

        try {
            const user = await User.findByPk(userId, {
                attributes: ["id"]
            });

            log("info", "gRPC CheckUser");
            callback(null, {
                exists: Boolean(user)
            });
        } catch (error) {
            log("error", "User lookup failed", { error: error.name });

            callback({
                code: grpc.status.INTERNAL,
                message: "User lookup failed"
            });
        }
    }

    server.addService(AuthService.service, {
        validateToken,
        checkUser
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
