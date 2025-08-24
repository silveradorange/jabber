const express = require("express")
const path = require("path")
const dataManager = require('../data/dataManager')
const { sanitizeUsername, getCurrentTimestamp } = require('../utils/messageUtils')
const { setupUploadHandlers } = require('./uploadRoutes')
const { ADMIN_SIGNUP_KEY } = require('../config/constants')
const { broadcast } = require('../websocket/broadcasting')
const fs = require("fs")

function setupRoutes(app) {
  // Static files
  app.use(express.static(path.join(__dirname, "..", "public")))

  // Setup upload routes
  setupUploadHandlers(app)

  
  // Serve main page
  app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "..", "public", "index.html"))
  })

  // Server stats endpoint
  app.get("/api/stats", (req, res) => {
    res.json({
      connectedUsers: dataManager.clients.size,
      totalUsers: Object.keys(dataManager.users).length,
      totalChannels: Object.keys(dataManager.channels).length,
      publicChannels: Object.values(dataManager.channels).filter(c => c.isPublic).length,
      uptime: process.uptime()
    })
  })

  // Get channels list
  app.get("/api/channels", (req, res) => {
    const { username } = req.query
    const userData = dataManager.getUser(username)
    
    if (!userData) {
      return res.status(401).json({ error: "User not found" })
    }
    
    const channelList = Object.values(dataManager.channels).map(channel => ({
      name: channel.name,
      isPublic: channel.isPublic,
      userCount: dataManager.getChannelClients(channel.name).size,
      canSee: channel.isPublic || userData.isAdmin
    })).filter(c => c.canSee)
    
    res.json(channelList)
  })

  // Get emojis list
  app.get("/api/emojis", (req, res) => {
    // Refresh emoji list from filesystem
    const availableEmojis = dataManager.refreshEmojis()
    
    const emojis = Object.values(availableEmojis).map(emoji => ({
      id: emoji.name,
      name: emoji.name,
      url: emoji.url,
      usage: `:${emoji.name}:`
    }))
    
    res.json({ success: true, count: emojis.length, emojis })
  })

  // User signup
  app.post("/api/signup", (req, res) => {
    const { username, password, adminKey } = req.body
    
    if (!username || !password) {
      return res.status(400).json({ error: "Username and password required" })
    }
    
    const cleanUsername = sanitizeUsername(username)
    if (cleanUsername.length < 2) {
      return res.status(400).json({ error: "Username must be at least 2 characters" })
    }
    
    if (dataManager.getUser(cleanUsername)) {
      return res.status(409).json({ error: "Username already exists" })
    }
    
    const isAdmin = adminKey === ADMIN_SIGNUP_KEY
    
    dataManager.createUser(cleanUsername, password, isAdmin)
    
    res.json({ 
      success: true, 
      isAdmin: isAdmin,
      message: isAdmin ? "Admin account created" : "Account created"
    })
  })

  // User login
  app.post("/api/login", (req, res) => {
    const { username, password } = req.body
    const userData = dataManager.getUser(username)
    
    if (!userData || userData.password !== password) {
      return res.status(401).json({ error: "Invalid credentials" })
    }
    
    if (userData.banned) {
      return res.status(403).json({ error: "Account banned" })
    }
    
    dataManager.updateUser(username, { lastSeen: Date.now() })
    
    res.json({
      success: true,
      userData: {
        username: userData.username,
        isAdmin: userData.isAdmin,
        color: userData.color,
        displayName: userData.displayName
      }
    })
  })



  // Test route
app.post("/api/test", (req, res) => {
  res.json({ message: "Test route works!", body: req.body })
})
  // Watch emoji folder for changes and auto-update emojis.json
  const emojiDir = path.join(__dirname, "..", "public", "emojis")

  if (fs.existsSync(emojiDir)) {
    fs.watch(emojiDir, { persistent: true }, (eventType, filename) => {
      if (!filename) return
      if (!/\.(png|gif)$/i.test(filename)) return

      console.log(`Emoji folder changed: ${filename} (${eventType})`)
      
      // Reload emojis from disk
      const customEmojis = dataManager.refreshEmojis()

      // Broadcast update to all clients
      broadcast({
        type: "emoji_update",
        emojis: Object.values(customEmojis).map(e => ({
          id: e.name,
          name: e.name,
          url: e.url,
          usage: `:${e.name}:`
        }))
      })
    })
  }
}

module.exports = {
  setupRoutes
}