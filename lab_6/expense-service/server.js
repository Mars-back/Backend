const { initTelemetry, observeHttp, log, stopOnSignal } = require("./src/telemetry");

const telemetry = initTelemetry("expense-service");
stopOnSignal(telemetry);

const express = require("express");
const sequelize = require("./src/database");
const createAuthenticate = require("./src/middleware/authenticate");
const { validateToken, checkUser } = require("./src/grpc/client");
const createAccountsRouter = require("./src/routes/accounts");
const createCategoriesRouter = require("./src/routes/categories");
const createRecordsRouter = require("./src/routes/records");
const createRpcRouter = require("./src/routes/rpc");
const { liveness, createReadiness } = require("./src/routes/health");
const { notFound, errorHandler } = require("./src/middleware/errorHandler");

const app = express();
const PORT = Number(process.env.PORT || 8080);

app.disable("x-powered-by");
app.use(observeHttp);
const authenticate = createAuthenticate(validateToken);

app.use(createRpcRouter(authenticate, checkUser));

app.use(express.json());

app.get("/healthz/live", liveness);
app.get("/healthz/ready", createReadiness(sequelize));

app.use(createAccountsRouter(authenticate, checkUser));
app.use(createCategoriesRouter(authenticate));
app.use(createRecordsRouter(authenticate, checkUser));

app.use(notFound);
app.use(errorHandler);

async function start() {
    try {
        await sequelize.authenticate();

        log("info", "Database connection established");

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
