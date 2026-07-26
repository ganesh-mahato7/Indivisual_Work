const request = require('supertest')
const { buildApp, mockDbFor } = require('./testUtils')

const app = buildApp()

// PASS — malformed email fails validation
test('register: invalid email format fails validation', async () => {
  mockDbFor({})

  const res = await request(app).post('/api/auth/register').send({
    username: 'validuser',
    email: 'not-an-email',
    password: 'ValidPass123',
  })

  expect(res.status).toBe(400)
  expect(res.body.errors).toBeDefined()
})