const { initTelemetry, observeHttp, log, stopOnSignal } = require("./src/telemetry");

const telemetry = initTelemetry("user-service");
stopOnSignal(telemetry);

const express = require("express");
const sequelize = require("./src/database");
const { getAuthConfig } = require("./src/config/auth");
const authRouter = require("./src/routes/auth");
const usersRouter = require("./src/routes/users");
const { liveness, createReadiness } = require("./src/routes/health");
const { notFound, errorHandler } = require("./src/middleware/errorHandler");
const startGrpcServer = require("./src/grpc/server");

const app = express();
const PORT = Number(process.env.PORT || 8080);

app.disable("x-powered-by");
app.use(observeHttp);
app.use(express.json());

app.get("/healthz/live", liveness);
app.get("/healthz/ready", createReadiness(sequelize));

app.use(authRouter);
app.use(usersRouter);

app.use(notFound);
app.use(errorHandler);

async function start() {
    try {
        getAuthConfig();

        await sequelize.authenticate();

        log("info", "Database connection established");

        const grpcPort = await startGrpcServer();

        log("info", "gRPC server started", { port: grpcPort });

        app.listen(PORT, "0.0.0.0", (error) => {
            if (error) {
                log("error", "HTTP startup failed", { error: error.name });
                process.exit(1);
            }

            log("info", "HTTP server started", { port: PORT });
        });
    } catch (error) {
        log("error", "Server startup failed", { error: error.name });
        process.exit(1);
    }
}

start();
