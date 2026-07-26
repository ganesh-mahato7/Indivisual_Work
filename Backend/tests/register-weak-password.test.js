const request = require('supertest')
const { buildApp, mockDbFor } = require('./testUtils')

const app = buildApp()

// PASS — password shorter than 8 chars fails validation
test('register: password under 8 characters fails validation', async () => {
  mockDbFor({})

  const res = await request(app).post('/api/auth/register').send({
    username: 'validuser',
    email: 'ok2@example.com',
    password: 'short',
  })

  expect(res.status).toBe(400)
  expect(res.body.errors).toBeDefined()
})