const test = require("node:test");
const assert = require("node:assert/strict");
const {
    request,
    expectStatus,
    login,
    getAdminToken,
    createCredentials,
    registerUser
} = require("./helpers/api");

const isolated = process.env.TEST_ISOLATED_DB === "1";

async function changeRole(userId, role, token) {
    return expectStatus(200, "PATCH", `/user/${userId}/role`, { role }, token);
}

async function getOnlyAdmin(token) {
    const username = process.env.TEST_ADMIN_USERNAME;
    assert.ok(username?.startsWith("security_"), "Use a disposable security_ administrator");

    const users = await expectStatus(200, "GET", "/users", undefined, token);
    const admins = users.filter(user => user.role === "admin");

    assert.equal(admins.length, 1);
    assert.equal(admins[0].username, username);

    return admins[0];
}

test("Previous tokens remain invalid after role is restored", async (t) => {
    const adminToken = await getAdminToken();
    const user = await registerUser(t, adminToken, "Token Version Test User");
    const oldUserToken = await login(user.username, user.password);

    const auditor = await changeRole(user.id, "auditor", adminToken);
    assert.equal(auditor.role, "auditor");
    assert.ok(!Object.hasOwn(auditor, "token_version"));

    await expectStatus(401, "GET", `/user/${user.id}`, undefined, oldUserToken);
    const oldAuditorToken = await login(user.username, user.password);

    const restored = await changeRole(user.id, "user", adminToken);
    assert.equal(restored.role, "user");

    await expectStatus(401, "GET", `/user/${user.id}`, undefined, oldUserToken);
    await expectStatus(401, "GET", `/user/${user.id}`, undefined, oldAuditorToken);

    const freshToken = await login(user.username, user.password);
    await expectStatus(200, "GET", `/user/${user.id}`, undefined, freshToken);

    await changeRole(user.id, "user", adminToken);
    await expectStatus(200, "GET", `/user/${user.id}`, undefined, freshToken);

    await changeRole(user.id, "auditor", adminToken);
    await expectStatus(401, "GET", "/users", undefined, oldAuditorToken);
});

test("Last administrator cannot be demoted or deleted", { skip: !isolated }, async () => {
    const token = await getAdminToken();
    const admin = await getOnlyAdmin(token);

    const results = await Promise.all([
        request("PATCH", `/user/${admin.id}/role`, { role: "user" }, token),
        request("DELETE", `/user/${admin.id}`, undefined, token)
    ]);

    for (const result of results) {
        assert.equal(result.status, 409);
        assert.equal(result.data.error, "conflict");
    }

    const profile = await expectStatus(200, "GET", `/user/${admin.id}`, undefined, token);
    assert.equal(profile.role, "admin");
});

test("Concurrent administrator demotions preserve an administrator", { skip: !isolated }, async () => {
    const originalToken = await getAdminToken();
    const original = await getOnlyAdmin(originalToken);
    const credentials = createCredentials("Second Administrator");
    const second = await expectStatus(201, "POST", "/register", credentials);

    await changeRole(second.id, "admin", originalToken);
    const secondToken = await login(credentials.username, credentials.password);

    const results = await Promise.all([
        request("PATCH", `/user/${original.id}/role`, { role: "user" }, originalToken),
        request("PATCH", `/user/${second.id}/role`, { role: "user" }, secondToken)
    ]);

    assert.deepEqual(results.map(result => result.status).sort((a, b) => a - b), [200, 409]);

    const originalDemoted = results[0].status === 200;
    const survivorToken = originalDemoted ? secondToken : originalToken;
    const users = await expectStatus(200, "GET", "/users", undefined, survivorToken);
    const admins = users.filter(user => user.role === "admin");

    assert.equal(admins.length, 1);
    assert.equal(admins[0].id, originalDemoted ? second.id : original.id);

    if (originalDemoted) {
        await changeRole(original.id, "admin", secondToken);
    }

    const restoredToken = await getAdminToken();
    await expectStatus(204, "DELETE", `/user/${second.id}`, undefined, restoredToken);
    await getOnlyAdmin(restoredToken);
});
