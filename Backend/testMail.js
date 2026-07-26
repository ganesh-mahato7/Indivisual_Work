require('dotenv').config()
const nodemailer = require('nodemailer')

const transporter = nodemailer.createTransport({
  host:   process.env.SMTP_HOST,
  port:   parseInt(process.env.SMTP_PORT),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
})

transporter.verify((error, success) => {
  if (error) {
    console.error('❌ SMTP connection failed:', error.message)
  } else {
    console.log('✅ SMTP connected — sending test email...')
    transporter.sendMail({
      from:    `"Kura Kani" <${process.env.SMTP_USER}>`,
      to:      process.env.SMTP_USER,
      subject: 'Kura Kani test email',
      text:    'If you see this, email is working!',
    }, (err, info) => {
      if (err) console.error('❌ Send failed:', err.message)
      else console.log('✅ Email sent:', info.messageId)
    })
  }
})