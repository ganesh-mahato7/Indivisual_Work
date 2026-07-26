const request = require('supertest')
const { buildApp, mockDbFor, getPasswordHash } = require('./testUtils')

const app = buildApp()

// SHOULD FAIL — banned account + wrong password leaks account existence.
// The controller checks `if (user.is_banned)` BEFORE verifying the
// password, so a banned account returns 403 "Account suspended" even
// when the password given is wrong. That contradicts the file's own
// stated goal (same error message whether the email doesn't exist or
// the password is wrong) — a wrong-password attempt on a banned
// account should arguably still get the generic 401, not reveal that
// the account exists and is banned. This is the ONE failing login test;
// it is not counted against the register group.
test('[EXPECTED TO FAIL] login: banned user with wrong password gets generic 401, not ban notice', async () => {
  const passwordHash = await getPasswordHash()
  mockDbFor({
    existingUsers: [{
      id: 1, username: 'banneduser', email: 'banned@example.com',
      password_hash: passwordHash, avatar_url: null,
      is_admin: false, is_banned: true, is_verified: true,
    }],
  })

  const res = await request(app).post('/api/auth/login').send({
    email: 'banned@example.com',
    password: 'TotallyWrongPassword', // deliberately wrong
  })

  // Expectation: generic invalid-credentials response, same as any
  // other wrong-password attempt.
  expect(res.status).toBe(401)
  expect(res.body.message).toBe('Invalid credentials')
})