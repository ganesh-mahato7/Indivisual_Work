const request = require('supertest')
const { buildApp, mockDbFor } = require('./testUtils')

const app = buildApp()

// PASS — duplicate email/username is rejected
test('register: duplicate email is rejected with 400', async () => {
  mockDbFor({ existingUsers: [{ id: 5 }] })

  const res = await request(app).post('/api/auth/register').send({
    username: 'anotheruser',
    email: 'taken@example.com',
    password: 'ValidPass123',
  })

  expect(res.status).toBe(400)
  expect(res.body.message).toMatch(/already taken/i)
})