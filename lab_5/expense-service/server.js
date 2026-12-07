const express = require("express");
const sequelize = require("./src/database");
const { liveness, createReadiness } = require("./src/routes/health");

const app = express();
const PORT = Number(process.env.PORT || 8080);

app.disable("x-powered-by");
app.use(express.json());

app.get("/healthz/live", liveness);
app.get("/healthz/ready", createReadiness(sequelize));

async function start() {
    try {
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
