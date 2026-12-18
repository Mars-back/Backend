const { log } = require("../telemetry");
const { context, trace, propagation, ROOT_CONTEXT, SpanStatusCode } = require("@opentelemetry/api");

const grpc = require("@grpc/grpc-js");

function createAuthorizationInterceptor(methodRoles, resolveIdentity) {
    const contexts = new WeakMap();

    function interceptor(method, call) {
        let cancelled = false;

        function reject(code, details) {
            const span = trace.getActiveSpan();
            span?.setStatus({ code: SpanStatusCode.ERROR });
            span?.setAttribute("rpc.grpc.status_code", code);
            log("warn", "gRPC authorization rejected", { status: code });
            if (!cancelled) {
                call.sendStatus({
                    code,
                    details,
                    metadata: new grpc.Metadata()
                });
            }
        }

        async function authorize(metadata, nextMetadata) {
            const allowedRoles = methodRoles.get(method.path);

            if (!allowedRoles) {
                reject(
                    grpc.status.PERMISSION_DENIED,
                    "Access denied"
                );
                return;
            }

            const authorization = metadata.get("authorization");

            const match = authorization.length === 1 &&
                typeof authorization[0] === "string" &&
                authorization[0].match(/^Bearer ([^\s]+)$/i);

            if (!match) {
                reject(
                    grpc.status.UNAUTHENTICATED,
                    "Invalid or missing access token"
                );
                return;
            }

            const token = match[1];

            let identity;

            try {
                identity = await resolveIdentity(token);
            } catch (error) {
                log("error", "gRPC authentication failed", { error: error.name });

                reject(
                    grpc.status.INTERNAL,
                    "Authentication service error"
                );
                return;
            }

            if (cancelled) {
                return;
            }

            if (!identity) {
                reject(
                    grpc.status.UNAUTHENTICATED,
                    "Invalid or missing access token"
                );
                return;
            }

            if (!allowedRoles.includes(identity.role)) {
                reject(
                    grpc.status.PERMISSION_DENIED,
                    "Access denied: insufficient privileges"
                );
                return;
            }

            contexts.set(metadata, {
                token,
                identity
            });

            nextMetadata(metadata);
        }

        return new grpc.ServerInterceptingCall(call, {
            start(next) {
                next({
                    async onReceiveMetadata(metadata, nextMetadata) {
                        const remote = propagation.extract(ROOT_CONTEXT, metadata, {
                            keys: carrier => Object.keys(carrier.getMap()),
                            get: (carrier, key) => carrier.get(key).map(String)
                        });

                        return context.with(remote, () =>
                            trace.getTracer("backend").startActiveSpan("grpc.authorize", async span => {
                                try {
                                    await authorize(metadata, nextMetadata);
                                } finally {
                                    span.end();
                                }
                            })
                        );
                    },

                    onCancel() {
                        cancelled = true;
                    }
                });
            }
        });
    }

    function getContext(metadata) {
        return contexts.get(metadata);
    }

    return {
        interceptor,
        getContext
    };
}

module.exports = createAuthorizationInterceptor;
