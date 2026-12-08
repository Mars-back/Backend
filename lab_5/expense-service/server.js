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

        console.log("Database connection established");

        app.listen(PORT, "0.0.0.0", (error) => {
            if (error) {
                console.error(error.message);
                process.exit(1);
            }

            console.log(`Expense service started on port ${PORT}`);
        });
    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
}

start();
