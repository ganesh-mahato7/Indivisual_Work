const request = require('supertest')
const { buildApp, mockDbFor, getPasswordHash } = require('./testUtils')

const app = buildApp()

// PASS — wrong password returns generic 401
test('login: wrong password returns 401 with generic message', async () => {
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
    password: 'WrongPassword1',
  })

  expect(res.status).toBe(401)
  expect(res.body.message).toBe('Invalid credentials')
})