
const test = require("node:test");
const assert = require("node:assert/strict");
const {
    liveness,
    createReadiness
} = require("../src/routes/health");

function createResponse() {
    return {
        statusCode: null,
        body: null,

        status(code) {
            this.statusCode = code;
            return this;
        },

        json(data) {
            this.body = data;
            return this;
        }
    };
}

test("Liveness returns status and timestamp", () => {
    const response = createResponse();

    liveness({}, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.status, "alive");

    assert.ok(
        Number.isFinite(Date.parse(response.body.timestamp))
    );
});

test("Liveness returns timestamp with frozen time", (t) => {
    const fixedDate = new Date("2026-10-05T12:00:00.000Z");

    t.mock.timers.enable({
        apis: ["Date"],
        now: fixedDate
    });

    const response = createResponse();

    liveness({}, response);

    assert.equal(response.statusCode, 200);
    assert.equal(
        response.body.timestamp,
        "2026-10-05T12:00:00.000Z"
    );
});

test("Readiness succeeds when database is available", async () => {
    const database = {
        async authenticate() {}
    };

    const response = createResponse();
    const readiness = createReadiness(database);

    await readiness({}, response);

    assert.equal(response.statusCode, 200);

    assert.deepEqual(response.body, {
        status: "ready",
        database: "connected"
    });
});

test("Readiness fails when database is unavailable", async () => {
    const database = {
        async authenticate() {
            throw new Error("Database unavailable");
        }
    };

    const response = createResponse();
    const readiness = createReadiness(database);

    await readiness({}, response);

    assert.equal(response.statusCode, 503);

    assert.deepEqual(response.body, {
        status: "not_ready",
        database: "unavailable"
    });
});
