const WebSocket = require("ws")
const express = require("express")
const http = require("http")
const path = require("path")
const cors = require("cors")
const helmet = require("helmet")
const rateLimit = require('express-rate-limit')
require('dotenv').config()

// Import our modules
const { loadJSON, saveJSON, ensureDirectories } = require('./utils/fileUtils')
const { setupWebSocket } = require('./websocket/wsHandler')
const { setupRoutes } = require('./routes/apiRoutes')
const { setupMiddleware } = require('./middleware/security')
const { startCleanupTasks } = require('./utils/cleanup')
const { authenticateToken } = require('./middleware/auth')

const app = express()
const server = http.createServer(app)

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
})

// Ensure required directories exist
ensureDirectories()

// Setup middleware
setupMiddleware(app)
app.use(limiter)

// Apply authentication to all routes except login/register
app.use(/^(?!\/auth\/).*$/, authenticateToken)

// Setup routes
setupRoutes(app)

// Setup WebSocket server with authentication
const wss = setupWebSocket(server)

// Start cleanup tasks
startCleanupTasks()

// Graceful shutdown with enhanced security
process.on('SIGTERM', async () => {
  console.log('Shutting down gracefully...')
  
  const shutdownMsg = {
    type: "server",
    content: "Server shutting down for maintenance",
    timestamp: new Date().toISOString()
  }
  
  // Use Promise.all for parallel execution
  await Promise.all(
    Array.from(wss.clients)
      .filter(client => client.readyState === WebSocket.OPEN)
      .map(client => {
        return new Promise(resolve => {
          client.send(JSON.stringify(shutdownMsg), resolve)
        })
      })
  )
  
  server.close(() => {
    console.log('Server closed')
    process.exit(0)
  })
})

const PORT = process.env.PORT || 1242
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})