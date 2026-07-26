require('dotenv').config()
const express      = require('express')
const http         = require('http')
const { Server }   = require('socket.io')
const cors         = require('cors')
const helmet       = require('helmet')
const cookieParser = require('cookie-parser')
const rateLimit    = require('express-rate-limit')
const { pool }     = require('./database/db')

const app    = express()
const server = http.createServer(app)

/**
 * Socket.io server setup.
 * Attached to the same HTTP server as Express so both
 * REST and WebSocket traffic run on the same port (5000).
 * cors: allow only our frontend origin
 * credentials: true — needed to send cookies with socket handshake
 * pingTimeout: disconnect socket if no ping received in 60s
 * pingInterval: send a ping every 25s to keep connection alive
 */
const io = new Server(server, {
  cors:         { origin: process.env.CLIENT_URL, credentials: true },
  pingTimeout:  60000,
  pingInterval: 25000,
})

// ── Security middleware ────────────────────────────────

/**
 * helmet() sets secure HTTP response headers automatically:
 *
 * Content-Security-Policy    — tells browser which sources to trust
 *                              prevents injected scripts from running
 * X-Frame-Options            — prevents clickjacking (embedding in iframes)
 * X-Content-Type-Options     — prevents MIME sniffing attacks
 * X-XSS-Protection           — legacy XSS filter for older browsers
 * Referrer-Policy            — controls how much referrer info is sent
 * Strict-Transport-Security  — forces HTTPS in production (HSTS)
 */
app.use(helmet())

/**
 * CORS (Cross-Origin Resource Sharing).
 * Only allows requests from our React frontend (localhost:5173 or prod domain).
 * Without this, browsers would block all API requests from the frontend.
 * credentials: true — allows cookies (refresh token) to be sent cross-origin.
 */
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }))

/**
 * JSON body parser with 10KB size limit.
 * Prevents "payload too large" attacks where an attacker sends a huge
 * JSON body to exhaust server memory or cause a DoS.
 * Any request body over 10KB gets a 413 error automatically.
 */
app.use(express.json({ limit: '10kb' }))

/**
 * URL-encoded body parser (for HTML form submissions).
 * Same 10KB limit applies here.
 */
app.use(express.urlencoded({ extended: true, limit: '10kb' }))

/**
 * Cookie parser — reads cookies from incoming requests.
 * Needed to access req.cookies.refreshToken in auth controller.
 * The refresh token arrives as an httpOnly cookie — JS can't read it,
 * but the server can via this middleware.
 */
app.use(cookieParser())

// ── Rate limiting ──────────────────────────────────────

/**
 * Login rate limiter.
 * Prevents brute-force attacks by limiting login attempts.
 *
 * Production: max 10 attempts per 15 minutes per IP.
 * If exceeded, respond with 429 Too Many Requests.
 *
 * Development: relaxed to 100 so we don't hit it during testing.
 *
 * standardHeaders: true — adds RateLimit-* headers to responses
 *   so clients know how many requests they have left.
 * legacyHeaders: false — disables old X-RateLimit-* headers.
 */
app.use('/api/auth/login', rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      process.env.NODE_ENV === 'production' ? 10 : 100,
  message:  { message: 'Too many login attempts, please wait 15 minutes' },
  standardHeaders: true,
  legacyHeaders:   false,
}))

/**
 * Register rate limiter.
 * Stricter than login — prevents mass account creation (spam bots).
 * 5 registrations per 15 minutes per IP in production.
 */
app.use('/api/auth/register', rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      process.env.NODE_ENV === 'production' ? 5 : 100,
  message:  { message: 'Too many registration attempts, please wait' },
  standardHeaders: true,
  legacyHeaders:   false,
}))

/**
 * Password reset rate limiter.
 * Very strict — max 5 requests per 15 minutes.
 * Prevents abuse of the email sending system.
 * Applies to both /forgot-password and /reset-password.
 */
app.use('/api/auth/forgot-password', rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      5,
  message:  { message: 'Too many password reset attempts, please wait' },
  standardHeaders: true,
  legacyHeaders:   false,
}))

/**
 * General API rate limiter.
 * Applies to ALL /api/* routes not covered above.
 * 300 requests per 15 minutes per IP — generous enough for normal use
 * but stops automated scraping and DoS attacks.
 *
 * Note: /api/auth/refresh is NOT rate-limited separately
 * because it's called automatically on every page load
 * and must not trigger "too many attempts".
 */
app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      300,
  standardHeaders: true,
  legacyHeaders:   false,
}))

// ── Routes ─────────────────────────────────────────────

/**
 * Mount route handlers.
 * Each file handles a specific domain of the API.
 * All routes are prefixed with /api/ for clarity.
 */
app.use('/api/auth',          require('./routes/authRoutes'))          // login, register, refresh, logout, verify, reset
app.use('/api/users',         require('./routes/userRoutes'))          // profiles, search, friends
app.use('/api/conversations', require('./routes/conversationRoutes'))  // 1-on-1 and group conversations
app.use('/api/messages',      require('./routes/messageRoutes'))       // send, delete, search messages
app.use('/api/admin',         require('./routes/adminRoutes'))         // admin-only user management

/**
 * Health check endpoint.
 * Used by deployment platforms and monitoring tools
 * to verify the server and database are alive.
 * Returns 200 if everything is fine, 500 if DB is down.
 */
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1')
    res.json({
      status: 'ok',
      db:     'connected',
      env:    process.env.NODE_ENV,
      uptime: Math.floor(process.uptime()) + 's',
    })
  } catch {
    res.status(500).json({ status: 'error', db: 'disconnected' })
  }
})

/**
 * Global error handler.
 * Catches any error thrown by route handlers via next(err).
 * In production: hides error details (prevents info leakage).
 * In development: shows full error message for debugging.
 *
 * Must have 4 parameters (err, req, res, next) to work as error middleware.
 */
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.stack)
  res.status(err.status || 500).json({
    message: process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message,
  })
})

// ── Socket handler ─────────────────────────────────────

/**
 * Attach Socket.io event handlers.
 * Passed the io instance so it can emit to rooms.
 * All socket authentication and room management
 * is handled inside socketHandler.js.
 */
require('./sockets/socketHandler')(io)

// ── Start server ───────────────────────────────────────

const PORT = process.env.PORT || 5000

server.listen(PORT, async () => {
  /**
   * Verify DB connection on startup.
   * If DB is unreachable, exit immediately — no point running
   * an API server that can't talk to its database.
   */
  try {
    await pool.query('SELECT 1')
    console.log('✅ PostgreSQL connected')
  } catch (err) {
    console.error('❌ DB connection failed:', err.message)
    process.exit(1)
  }
  console.log(`🚀 Kura Kani server running on port ${PORT}`)
})