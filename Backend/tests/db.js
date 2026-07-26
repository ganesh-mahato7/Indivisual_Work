// Manual mock of database/db.js — replaces the real Postgres pool with a
// jest.fn() that testUtils.js configures via mockDbFor().
module.exports = { query: jest.fn() }