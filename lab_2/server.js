const express = require("express");
const usersRouter = require("./src/routes/users");
const categoriesRouter = require("./src/routes/categories");
const recordsRouter = require("./src/routes/records");
const { notFound, errorHandler } = require("./src/middleware/errorHandler");

const app = express();
const PORT = Number(process.env.PORT || 8082);

app.use(express.json());

app.get("/healthz/live", (req, res) => {
    res.status(200).json({
        status: "alive",
        timestamp: new Date().toISOString()
    });
});

app.use(usersRouter);
app.use(categoriesRouter);
app.use(recordsRouter);

app.use(notFound);
app.use(errorHandler);

app.listen(PORT, "0.0.0.0", (error) => {
    if (error) {
        console.error(error.message);
        process.exit(1);
    }

    console.log(`Server started on port ${PORT}`);
});
