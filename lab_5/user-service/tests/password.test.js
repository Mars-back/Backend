const test = require("node:test");
const assert = require("node:assert/strict");
const {
    hashPassword,
    verifyPassword
} = require("../src/security/password");

const password = "TestPassword123!";

test("Password is hashed using Argon2id", async () => {
    const hash = await hashPassword(password);

    assert.notEqual(hash, password);
    assert.match(hash, /^\$argon2id\$/);
});

test("Correct password is accepted", async () => {
    const hash = await hashPassword(password);

    assert.equal(await verifyPassword(password, hash), true);
});

test("Incorrect password is rejected", async () => {
    const hash = await hashPassword(password);

    assert.equal(await verifyPassword("WrongPassword", hash), false);
});

test("Identical passwords produce different hashes", async () => {
    const firstHash = await hashPassword(password);
    const secondHash = await hashPassword(password);

    assert.notEqual(firstHash, secondHash);
    assert.equal(await verifyPassword(password, firstHash), true);
    assert.equal(await verifyPassword(password, secondHash), true);
});
