const { loadJSON, saveJSON, loadAvailableEmojis } = require('../utils/fileUtils')
const { USERS_FILE, CHANNELS_FILE, EMOJIS_FILE } = require('../config/constants')

class DataManager {
  constructor() {
    this.users = loadJSON(USERS_FILE, {})
    this.channels = loadJSON(CHANNELS_FILE, { 
      general: { 
        name: 'general', 
        isPublic: true, 
        messages: [],
        created: new Date().toISOString()
      }
    })
    this.customEmojis = loadAvailableEmojis()
    
    // Client tracking
    this.clients = new Map() // ws -> clientData
    this.channelClients = new Map() // channel -> Set of ws
    this.activeUsers = new Map() // username -> ws
    this.userRateLimits = new Map() // username -> timestamps[]
  }

  // User operations
  getUser(username) {
    return this.users[username]
  }

  createUser(username, password, isAdmin = false) {
    this.users[username] = {
      username,
      displayName: { type: 'text', text: username },
      password, // In production, hash this!
      isAdmin,
      color: '#93c5fd',
      created: new Date().toISOString(),
      lastSeen: Date.now()
    }
    this.saveUsers()
    return this.users[username]
  }

  updateUser(username, updates) {
    if (this.users[username]) {
      Object.assign(this.users[username], updates)
      this.saveUsers()
      return true
    }
    return false
  }

  saveUsers() {
    saveJSON(USERS_FILE, this.users)
  }

  // Channel operations
  getChannel(channelName) {
    return this.channels[channelName]
  }

  createChannel(channelName, isPublic = true, createdBy = 'system') {
    this.channels[channelName] = {
      name: channelName,
      isPublic: !!isPublic,
      messages: [],
      created: new Date().toISOString(),
      createdBy
    }
    this.saveChannels()
    return this.channels[channelName]
  }

  addMessage(channelName, message) {
    const channel = this.channels[channelName]
    if (!channel) return false

    channel.messages.push(message)
    if (channel.messages.length > require('../config/constants').MAX_HISTORY) {
      channel.messages.shift()
    }
    this.saveChannels()
    return true
  }

  saveChannels() {
    saveJSON(CHANNELS_FILE, this.channels)
  }

  // Client management
  addClient(ws, clientData) {
    this.clients.set(ws, clientData)
    
    // Handle active users
    if (this.activeUsers.has(clientData.username)) {
      const oldWs = this.activeUsers.get(clientData.username)
      if (oldWs.readyState === 1) { // WebSocket.OPEN = 1
        oldWs.send(JSON.stringify({ 
          type: "error", 
          content: "Another person has signed in" 
        }))
        oldWs.close()
      }
    }
    this.activeUsers.set(clientData.username, ws)
    
    // Add to channel
    this.addToChannel(ws, clientData.currentChannel)
  }

  removeClient(ws) {
    const clientData = this.clients.get(ws)
    if (clientData) {
      // Remove from active users
      if (this.activeUsers.get(clientData.username) === ws) {
        this.activeUsers.delete(clientData.username)
      }
      
      // Remove from channel
      this.removeFromChannel(ws, clientData.currentChannel)
      
      // Remove from clients
      this.clients.delete(ws)
      
      return clientData
    }
    return null
  }

  addToChannel(ws, channelName) {
    if (!this.channelClients.has(channelName)) {
      this.channelClients.set(channelName, new Set())
    }
    this.channelClients.get(channelName).add(ws)
  }

  removeFromChannel(ws, channelName) {
    const channelSet = this.channelClients.get(channelName)
    if (channelSet) {
      channelSet.delete(ws)
    }
  }

  getChannelUsers(channelName) {
    const channelSet = this.channelClients.get(channelName)
    if (!channelSet) return []
    
    return Array.from(channelSet)
      .map(ws => {
        const clientData = this.clients.get(ws)
        return clientData ? clientData.username : null
      })
      .filter(Boolean)
  }

  getChannelClients(channelName) {
    return this.channelClients.get(channelName) || new Set()
  }

  // Rate limiting
  isRateLimited(username) {
    const now = Date.now()
    const userLimits = this.userRateLimits.get(username) || []
    const recentMessages = userLimits.filter(timestamp => now - timestamp < 60000)
    
    if (recentMessages.length >= require('../config/constants').RATE_LIMIT) {
      return true
    }
    
    recentMessages.push(now)
    this.userRateLimits.set(username, recentMessages)
    return false
  }

  cleanupRateLimits() {
    const now = Date.now()
    for (let [username, timestamps] of this.userRateLimits) {
      const recent = timestamps.filter(t => now - t < 60000)
      if (recent.length === 0) {
        this.userRateLimits.delete(username)
      } else {
        this.userRateLimits.set(username, recent)
      }
    }
  }

  cleanupInactiveUsers() {
    const cutoff = Date.now() - (require('../config/constants').INACTIVE_DAYS * 24 * 60 * 60 * 1000)
    let cleaned = 0
    
    for (const [username, userData] of Object.entries(this.users)) {
      if (userData.lastSeen < cutoff && !userData.isAdmin) {
        delete this.users[username]
        cleaned++
      }
    }
    
    if (cleaned > 0) {
      this.saveUsers()
      console.log(`Cleaned up ${cleaned} inactive users`)
    }
  }

  refreshEmojis() {
    this.customEmojis = loadAvailableEmojis()
    saveJSON(EMOJIS_FILE, this.customEmojis)
    return this.customEmojis
  }

  cleanupChannels() {
    const oneHour = 60 * 60 * 1000
    const cutoff = Date.now() - oneHour
    let cleaned = 0

    for (const [channelName, channelData] of Object.entries(this.channels)) {
      // skip general, admin channels, or draker’s creations
      if (
        channelName === "general" || 
        channelData.createdBy === "draker" ||
        channelData.dontDelete === true
      ) {
        continue
      }

      // get last activity time
      let lastActivity = new Date(channelData.created).getTime()
      if (channelData.messages.length > 0) {
        const lastMsg = channelData.messages[channelData.messages.length - 1]
        lastActivity = new Date(lastMsg.timestamp).getTime()
      }

      if (lastActivity < cutoff) {
        delete this.channels[channelName]
        cleaned++
      }
    }

    if (cleaned > 0) {
      this.saveChannels()
      console.log(`Cleaned up ${cleaned} inactive channels`)
    }
  }

}

module.exports = new DataManager()