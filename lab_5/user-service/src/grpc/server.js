const grpc = require("@grpc/grpc-js");
const AuthService = require("./contract");
const resolveIdentity = require("../security/identity");
const { ROLES } = require("../config/auth");
const createAuthorizationInterceptor = require("./interceptor");

function startGrpcServer() {
    const methodRoles = new Map([
        [AuthService.service.ValidateToken.path, ROLES]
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

        callback(null, {
            is_valid: true,
            user_id: String(identity.userId),
            roles: [identity.role]
        });
    }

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
