const request = require('supertest')
const { buildApp, mockDbFor, PLAIN_PASSWORD, getPasswordHash } = require('./testUtils')

const app = buildApp()

// PASS — correct credentials return 200 + accessToken, no password hash leaked
test('login: valid credentials return 200 with accessToken', async () => {
  const passwordHash = await getPasswordHash()
  mockDbFor({
    existingUsers: [{
      id: 1, username: 'validuser', email: 'validuser@example.com',
      password_hash: passwordHash, avatar_url: null,
      is_admin: false, is_banned: false, is_verified: true,
    }],
  })

  const res = await request(app).post('/api/auth/login').send({
    email: 'validuser@example.com',
    password: PLAIN_PASSWORD,
  })

  expect(res.status).toBe(200)
  expect(res.body).toHaveProperty('accessToken')
  expect(res.body.user.password_hash).toBeUndefined()
})