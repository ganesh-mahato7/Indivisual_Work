const request = require('supertest')
const { buildApp, mockDbFor } = require('./testUtils')

const app = buildApp()

// PASS — valid input succeeds and returns a token + user object
test('register: valid registration returns 201 with accessToken and user', async () => {
  mockDbFor({
    existingUsers: [],
    newUserRow: {
      id: 1, username: 'newuser', email: 'newuser@example.com',
      avatar_url: null, is_admin: false, is_verified: false,
    },
  })

  const res = await request(app).post('/api/auth/register').send({
    username: 'newuser',
    email: 'newuser@example.com',
    password: 'ValidPass123',
  })

  expect(res.status).toBe(201)
  expect(res.body).toHaveProperty('accessToken')
  expect(res.body.user).toMatchObject({ username: 'newuser', email: 'newuser@example.com' })
})