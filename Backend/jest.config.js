module.exports = {
  testEnvironment: 'node',
  moduleNameMapper: {
    '^\\.\\./database/db$': '<rootDir>/tests/db.js',
    '^\\.\\./config/mailer$': '<rootDir>/tests/mailer.js',
  },
}