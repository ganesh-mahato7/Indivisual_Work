const request = require('supertest')
const { buildApp, mockDbFor } = require('./testUtils')

const app = buildApp()

// PASS — username shorter than 3 chars fails validation
test('register: username under 3 characters fails validation', async () => {
  mockDbFor({})

  const res = await request(app).post('/api/auth/register').send({
    username: 'ab',
    email: 'ok@example.com',
    password: 'ValidPass123',
  })

  expect(res.status).toBe(400)
  expect(res.body.errors).toBeDefined()
})