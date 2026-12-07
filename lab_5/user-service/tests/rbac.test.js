const test = require("node:test");
const assert = require("node:assert/strict");
const authorize = require("../src/middleware/authorize");

test("Administrator has access to admin routes", () => {
    const middleware = authorize("admin");
    const req = {
        auth: { userId: 1, role: "admin" }
    };

    let called = false;

    middleware(req, {}, () => {
        called = true;
    });

    assert.equal(called, true);
});

test("User cannot access admin routes", () => {
    const middleware = authorize("admin");
    const req = {
        auth: { userId: 2, role: "user" }
    };

    assert.throws(
        () => middleware(req, {}, () => {}),
        {
            status: 403,
            code: "forbidden"
        }
    );
});

test("Auditor can access read-only routes", () => {
    const middleware = authorize("auditor", "admin");
    const req = {
        auth: { userId: 3, role: "auditor" }
    };

    let called = false;

    middleware(req, {}, () => {
        called = true;
    });

    assert.equal(called, true);
});

test("Auditor cannot access write routes", () => {
    const middleware = authorize("user", "admin");
    const req = {
        auth: { userId: 3, role: "auditor" }
    };

    assert.throws(
        () => middleware(req, {}, () => {}),
        {
            status: 403,
            code: "forbidden"
        }
    );
});

test("Unauthenticated request is rejected", () => {
    const middleware = authorize("admin");

    assert.throws(
        () => middleware({}, {}, () => {}),
        {
            status: 401,
            code: "unauthorized"
        }
    );
});
