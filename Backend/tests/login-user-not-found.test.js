const request = require('supertest')
const { buildApp, mockDbFor } = require('./testUtils')

const app = buildApp()

// PASS — unknown email returns the SAME generic message (no enumeration)
test('login: unknown email returns 401 with generic message', async () => {
  mockDbFor({ existingUsers: [] })

  const res = await request(app).post('/api/auth/login').send({
    email: 'nobody@example.com',
    password: 'WhateverPass1',
  })

  expect(res.status).toBe(401)
  expect(res.body.message).toBe('Invalid credentials')
})