// Shared test utilities used by every *.test.js file in this folder.
// Not a test file itself — no test()/expect() calls here.

process.env.JWT_ACCESS_SECRET  = process.env.JWT_ACCESS_SECRET  || 'test_access_secret'
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test_refresh_secret'
process.env.PEPPER             = process.env.PEPPER             || 'test_pepper'
process.env.NODE_ENV           = 'test'

const express = require('express')
const cookieParser = require('cookie-parser')
const bcrypt = require('bcryptjs')
const authRoutes = require('../routes/authRoutes')
const { query } = require('./db')

// Builds the Express app under test (mounts the real authRoutes; DB and
// mailer are swapped for mocks via jest.config.js moduleNameMapper).
function buildApp() {
  const app = express()
  app.use(express.json())
  app.use(cookieParser())
  app.use('/api/auth', authRoutes)
  return app
}

// Routes every mocked query() call based on the SQL text, so each test
// only has to describe what data should exist, not the exact call order.
function mockDbFor({ existingUsers = [], newUserRow = null } = {}) {
  query.mockReset()
  query.mockImplementation((sql) => {
    const s = sql.replace(/\s+/g, ' ').trim()

    if (/SELECT id FROM users WHERE email = \$1 OR username = \$2/i.test(s)) {
      return Promise.resolve({ rows: existingUsers })
    }
    if (/INSERT INTO users/i.test(s)) {
      return Promise.resolve({ rows: [newUserRow] })
    }
    if (/SELECT id, username, email, password_hash/i.test(s)) {
      return Promise.resolve({ rows: existingUsers })
    }
    if (/UPDATE users SET is_online/i.test(s)) {
      return Promise.resolve({ rows: [] })
    }
    if (/DELETE FROM refresh_tokens/i.test(s)) {
      return Promise.resolve({ rows: [] })
    }
    if (/INSERT INTO refresh_tokens/i.test(s)) {
      return Promise.resolve({ rows: [] })
    }
    return Promise.resolve({ rows: [] })
  })
}

// Precomputed real bcrypt hash (with pepper applied, same as production)
// so login tests can compare against a genuine hash without recomputing
// it every time (bcrypt hashing is deliberately slow).
const PLAIN_PASSWORD = 'CorrectPass123'
let cachedHash = null

async function getPasswordHash() {
  if (!cachedHash) {
    cachedHash = await bcrypt.hash(`${process.env.PEPPER}:${PLAIN_PASSWORD}`, 4) // low cost = fast tests
  }
  return cachedHash
}

module.exports = { buildApp, mockDbFor, PLAIN_PASSWORD, getPasswordHash }