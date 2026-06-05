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
const io     = new Server(server, {
  cors:         { origin: process.env.CLIENT_URL, credentials: true },
  pingTimeout:  60000,
  pingInterval: 25000,
})

app.use(helmet())
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }))
app.use(express.json({ limit: '10kb' }))
app.use(express.urlencoded({ extended: true, limit: '10kb' }))
app.use(cookieParser())

app.use('/api/auth', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 20 : 100,
  message: { message: 'Too many attempts, please wait' },
  standardHeaders: true, legacyHeaders: false,
}))

app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300, standardHeaders: true, legacyHeaders: false,
}))

app.use('/api/auth',          require('./routes/authRoutes'))
app.use('/api/users',         require('./routes/userRoutes'))
app.use('/api/conversations', require('./routes/conversationRoutes'))
app.use('/api/messages',      require('./routes/messageRoutes'))
app.use('/api/admin',         require('./routes/adminRoutes'))

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1')
    res.json({ status: 'ok', db: 'connected' })
  } catch {
    res.status(500).json({ status: 'error', db: 'disconnected' })
  }
})

app.use((err, req, res, next) => {
  console.error(err.stack)
  res.status(err.status || 500).json({ message: err.message || 'Internal server error' })
})

require('./sockets/socketHandler')(io)

const PORT = process.env.PORT || 5000
server.listen(PORT, async () => {
  try {
    await pool.query('SELECT 1')
    console.log('PostgreSQL connected')
  } catch (err) {
    console.error('DB connection failed:', err.message)
    process.exit(1)
  }
  console.log(`Kura Kani server running on port ${PORT}`)
})