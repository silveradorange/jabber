const helmet = require("helmet")
const cors = require("cors")
const express = require("express")

function setupMiddleware(app) {
  // Security middleware
  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" }
  }))

  // CORS middleware
  app.use(cors())

  // Body parsing middleware
  app.use(express.json())
  app.use(express.urlencoded({ extended: true }))

  // Request logging middleware
  app.use((req, res, next) => {
    const timestamp = new Date().toISOString()
    console.log(`${timestamp} - ${req.method} ${req.url}`)
    next()
  })

  // Error handling middleware
  app.use((err, req, res, next) => {
    console.error('Express error:', err)
    
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'File too large' })
      }
    }
    
    res.status(500).json({ error: 'Internal server error' })
  })
}

module.exports = {
  setupMiddleware
}