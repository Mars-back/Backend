function liveness(req, res) {
    res.status(200).json({
        status: "alive",
        timestamp: new Date().toISOString()
    });
}

function createReadiness(database) {
    return async (req, res) => {
        try {
            await database.authenticate();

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
    };
}

module.exports = {
    liveness,
    createReadiness
};
