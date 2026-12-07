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

        console.log("Database connection established");

        const grpcPort = await startGrpcServer();

        console.log(`gRPC server started on port ${grpcPort}`);

        app.listen(PORT, "0.0.0.0", (error) => {
            if (error) {
                console.error(error.message);
                process.exit(1);
            }

            console.log(`User service started on port ${PORT}`);
        });
    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
}

start();
