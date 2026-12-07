const express = require("express");
const sequelize = require("./src/database");
const { getAuthConfig } = require("./src/config/auth");
const authRouter = require("./src/routes/auth");
const usersRouter = require("./src/routes/users");
const categoriesRouter = require("./src/routes/categories");
const recordsRouter = require("./src/routes/records");
const accountsRouter = require("./src/routes/accounts");
const { notFound, errorHandler } = require("./src/middleware/errorHandler");

const app = express();
const PORT = Number(process.env.PORT || 8084);

app.disable("x-powered-by");
app.use(express.json());

app.get("/healthz/live", (req, res) => {
    res.status(200).json({
        status: "alive",
        timestamp: new Date().toISOString()
    });
});

app.get("/healthz/ready", async (req, res) => {
    try {
        await sequelize.authenticate();

        res.status(200).json({
            status: "ready",
            database: "connected"
        });
    } catch {
        res.status(503).json({
            status: "not_ready",
            database: "unavailable"
        });
    }
});

app.use(authRouter);
app.use(usersRouter);
app.use(categoriesRouter);
app.use(recordsRouter);
app.use(accountsRouter);

app.use(notFound);
app.use(errorHandler);

async function start() {
    try {
        getAuthConfig();

        await sequelize.authenticate();

        console.log("Database connection established");

        app.listen(PORT, "0.0.0.0", (error) => {
            if (error) {
                console.error(error.message);
                process.exit(1);
            }

            console.log(`Server started on port ${PORT}`);
        });
    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
}

start();
