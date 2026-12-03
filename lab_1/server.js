const express = require("express");

const app = express();
const PORT = Number(process.env.PORT || 8081);

app.get("/healthz/live", (req, res) => {
    res.status(200).json({
        status: "alive",
        timestamp: new Date().toISOString()
    });
});

app.get("/healthz/ready", (req, res) => {
    res.status(200).json({
        status: "ready",
        database: "not_connected_yet",
        timestamp: new Date().toISOString()
    });
});

app.listen(PORT, "0.0.0.0", (error) => {
    if (error) {
        console.error(error.message);
        process.exit(1);
    }

    console.log(`Server started on port ${PORT}`);
});
