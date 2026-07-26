const request = require('supertest')
const { buildApp, mockDbFor } = require('./testUtils')

const app = buildApp()

// SHOULD FAIL — usernames that only differ by case are NOT caught as
// duplicates. The register query does `WHERE username = $2`, which in
// Postgres is a case-SENSITIVE comparison, so "JohnDoe" and "johndoe"
// are treated as different usernames. This test encodes the (reasonable)
// expectation that usernames should be unique case-insensitively — it
// fails against the current implementation, exposing that gap.
test('[EXPECTED TO FAIL] register: username differing only by case is rejected as duplicate', async () => {
  // Simulate real Postgres behaviour: exact, case-sensitive match only,
  // so an existing "JohnDoe" does NOT show up when registering "johndoe".
  mockDbFor({
    existingUsers: [],
    newUserRow: {
      id: 2, username: 'johndoe', email: 'johndoe2@example.com',
      avatar_url: null, is_admin: false, is_verified: false,
    },
  })

  const res = await request(app).post('/api/auth/register').send({
    username: 'johndoe', // "JohnDoe" already exists in the (simulated) DB
    email: 'johndoe2@example.com',
    password: 'ValidPass123',
  })

  // Expectation: should be rejected as a duplicate username.
  expect(res.status).toBe(400)
})