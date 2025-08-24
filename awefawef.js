const WebSocket = require("ws")
const express = require("express")
const http = require("http")
const path = require("path")
const cors = require("cors")
const helmet = require("helmet")
const fs = require("fs")
const multer = require("multer")
const crypto = require("crypto")
const sanitizeHtml = require('sanitize-html')

const CustomFilter = require('./config/wordfilter.js');
const wordFilter = new CustomFilter();

const app = express()
const server = http.createServer(app)

// Ensure required directories exist
const dirs = ['data', 'public', 'public/emojis']
dirs.forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
})

const uploadDirs = ['public/uploads']
uploadDirs.forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
})

// Data file paths
const USERS_FILE = 'data/users.json'
const CHANNELS_FILE = 'data/channels.json'
const EMOJIS_FILE = 'data/emojis.json'

// Load or initialize data
let users = loadJSON(USERS_FILE, {})
let channels = loadJSON(CHANNELS_FILE, { 
  general: { 
    name: 'general', 
    isPublic: true, 
    messages: [],
    created: new Date().toISOString()
  }
})
let customEmojis = loadJSON(EMOJIS_FILE, {})

// Constants
const ADMIN_SIGNUP_KEY = "GqK25£1|p[3/"
const MAX_HISTORY = 100
const MAX_MESSAGE_LENGTH = 2000
const RATE_LIMIT = 50
const INACTIVE_DAYS = 3
const MAX_EMOJI_SIZE = 1024 * 1024 // 1MB

let activeUsers = new Map()

// Configure multer for user image uploads
const userUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'public/uploads/'),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname)
      const name = crypto.randomBytes(8).toString('hex')
      cb(null, name + ext)
    }
  }),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: (req, file, cb) => {
    const allowed = ['image/png','image/jpeg','image/gif','image/webp']
    cb(null, allowed.includes(file.mimetype))
  }
})

const displayNameUpload = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => {
            // Ensure the directory exists
            const uploadDir = 'public/uploads/displaynames/';
            if (!fs.existsSync(uploadDir)) {
                fs.mkdirSync(uploadDir, { recursive: true });
            }
            cb(null, uploadDir);
        },
        filename: (req, file, cb) => {
            // Generate a temporary filename first, we'll rename it later
            const ext = path.extname(file.originalname).toLowerCase();
            const tempName = `temp_${crypto.randomBytes(8).toString('hex')}${ext}`;
            cb(null, tempName);
        }
    }),
    limits: { fileSize: 1024 * 1024 }, // 1MB max
    fileFilter: (req, file, cb) => {
        // Only allow png/gif/jpeg
        if (!/^image\/(png|gif|jpeg)$/i.test(file.mimetype)) {
            return cb(new Error('Only PNG, GIF, and JPEG images are allowed'));
        }
        cb(null, true);
    }
});

// Add new endpoint for display name image upload
app.post("/api/update-display-image", displayNameUpload.single('image'), async (req, res) => {
    try {
        const { username } = req.body;
        if (!username) {
            // Clean up the uploaded file
            if (req.file) {
                fs.unlinkSync(req.file.path);
            }
            return res.status(400).json({ error: "No username provided" });
        }

        if (!users[username]) {
            // Clean up the uploaded file
            if (req.file) {
                fs.unlinkSync(req.file.path);
            }
            return res.status(404).json({ error: "User not found" });
        }

        if (!req.file) {
            return res.status(400).json({ error: "No image file uploaded" });
        }

        // Verify image is 88x31 using sharp
        const sharp = require('sharp');
        const image = sharp(req.file.path);
        const metadata = await image.metadata();
        
        if (metadata.width !== 88 || metadata.height !== 31) {
            fs.unlinkSync(req.file.path);
            return res.status(400).json({ error: "Image must be 88x31 pixels" });
        }

        // Generate the final filename with username
        const ext = path.extname(req.file.originalname).toLowerCase();
        const safeName = username.replace(/[^a-z0-9]/gi, '_');
        const finalFilename = `${safeName}_badge${ext}`;
        const finalPath = path.join('public/uploads/displaynames/', finalFilename);

        // Move the file to its final location
        fs.renameSync(req.file.path, finalPath);

        // Update user data
        users[username].displayName = {
            type: 'image',
            url: `/uploads/displaynames/${finalFilename}`
        };
        
        saveJSON(USERS_FILE, users);
        res.json({ success: true, url: users[username].displayName.url });
    } catch (err) {
        // Clean up the uploaded file if there was an error
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        res.status(500).json({ error: err.message });
    }
});

// Image upload endpoint - now works for all authenticated users
app.post("/api/upload-image", userUpload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" })
  
  // Optional: Add authentication check if you want
  // const { username } = req.body
  // if (!username || !users[username]) {
  //   return res.status(401).json({ error: "Authentication required" })
  // }
  
  res.json({ 
    success: true,
    url: `/uploads/${req.file.filename}`,
    filename: req.file.filename
  })
})

// Security and CORS middleware
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" }
}))
app.use(cors())
app.use(express.json())
app.use(express.static(path.join(__dirname, "public")))

// Configure multer for emoji uploads (admin only)
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'public/emojis/')
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname)
    const name = crypto.randomBytes(8).toString('hex')
    cb(null, name + ext)
  }
})

const upload = multer({ 
  storage,
  limits: { fileSize: MAX_EMOJI_SIZE },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/png', 'image/gif']
    cb(null, allowedTypes.includes(file.mimetype))
  }
})

// Create WebSocket server
const wss = new WebSocket.Server({ server })

// Client tracking
let clients = new Map() // ws -> clientData
let channelClients = new Map() // channel -> Set of ws
let userRateLimits = new Map()

function loadJSON(filepath, defaultData) {
  try {
    if (fs.existsSync(filepath)) {
      return JSON.parse(fs.readFileSync(filepath, 'utf8'))
    }
  } catch (err) {
    console.error(`Error loading ${filepath}:`, err)
  }
  return defaultData
}

function saveJSON(filepath, data) {
  try {
    fs.writeFileSync(filepath, JSON.stringify(data, null, 2))
  } catch (err) {
    console.error(`Error saving ${filepath}:`, err)
  }
}

function generateId() {
  return crypto.randomBytes(6).toString('hex')
}

function getCurrentTimestamp() {
  return new Date().toISOString()
}

function sanitizeMessage(message) {
    let filteredMessage;
    
    try {
        filteredMessage = wordFilter.clean(message);
    } catch (err) {
        console.error("wordFilter.clean error:", err);
        // If word filter crashes, just use the original message
        filteredMessage = message;
    }

    return sanitizeHtml(filteredMessage, {
        allowedTags: [
            'b', 'i', 'rainbow', 'sparkle', 'blur', 
            'blurrier', 'smudge', 'mirror', 'rumble', 'shudder'
        ],
        allowedAttributes: {},
        disallowedTagsMode: 'discard',
        transformTags: {
            'rb': 'rainbow',
            'rainbow': 'rainbow',
            'sp': 'sparkle',
            'sparkle': 'sparkle',
            'bl': 'blur',
            'blur': 'blur',
            'blr': 'blurrier',
            'blurrier': 'blurrier',
            'sm': 'smudge',
            'smudge': 'smudge',
            'mi': 'mirror',
            'mirror': 'mirror',
            'ru': 'rumble',
            'rumble': 'rumble',
            'sh': 'shudder',
            'shudder': 'shudder',
        }
    }).trim().substring(0, MAX_MESSAGE_LENGTH);
}

function sanitizeUsername(username) {
  // Basic sanitization for usernames
  return username.replace(/<script[^>]*>.*?<\/script>/gi, '')
                .trim()
                .substring(0, 30)
}

function isRateLimited(username) {
  const now = Date.now()
  const userLimits = userRateLimits.get(username) || []
  const recentMessages = userLimits.filter(timestamp => now - timestamp < 60000)
  
  if (recentMessages.length >= RATE_LIMIT) return true
  
  recentMessages.push(now)
  userRateLimits.set(username, recentMessages)
  return false
}

// Load available emojis from filesystem
function loadAvailableEmojis() {
  const emojiDir = path.join(__dirname, "public/emojis")
  const availableEmojis = {}
  
  try {
    const files = fs.readdirSync(emojiDir)
    files.forEach(file => {
      if (/\.(png|gif)$/i.test(file)) {
        const name = path.parse(file).name
        availableEmojis[name] = {
          name: name,
          filename: file,
          url: `/emojis/${file}`
        }
      }
    })
  } catch (err) {
    console.error("Error loading emojis:", err)
  }
  
  return availableEmojis
}

// Initialize emojis on startup
customEmojis = loadAvailableEmojis()

function handleEditMessage(ws, msg) {
  const clientData = clients.get(ws)
  if (!clientData) return

  const { messageId, newContent } = msg
  const channelData = channels[clientData.currentChannel]
  
  if (!channelData) return

  const messageIndex = channelData.messages.findIndex(m => m.id === messageId)
  if (messageIndex === -1) {
    ws.send(JSON.stringify({
      type: "error",
      content: "Message not found"
    }))
    return
  }

  const message = channelData.messages[messageIndex]
  
  // Only allow editing own messages or admin can edit any
  if (message.from !== clientData.username && !clientData.isAdmin) {
    ws.send(JSON.stringify({
      type: "error",
      content: "Cannot edit this message"
    }))
    return
  }

  // Update message
  message.content = sanitizeMessage(newContent)
  message.edited = true
  message.editedAt = getCurrentTimestamp()
  
  saveJSON(CHANNELS_FILE, channels)
  
  broadcastToChannel(clientData.currentChannel, {
    type: "message_edited",
    messageId: messageId,
    newContent: message.content,
    edited: true,
    editedAt: message.editedAt
  })
}

function handleDeleteMessage(ws, msg) {
  const clientData = clients.get(ws)
  if (!clientData) return

  const { messageId } = msg
  const channelData = channels[clientData.currentChannel]
  
  if (!channelData) return

  const messageIndex = channelData.messages.findIndex(m => m.id === messageId)
  if (messageIndex === -1) {
    ws.send(JSON.stringify({
      type: "error",
      content: "Message not found"
    }))
    return
  }

  const message = channelData.messages[messageIndex]
  
  // Only allow deleting own messages or admin can delete any
  if (message.from !== clientData.username && !clientData.isAdmin) {
    ws.send(JSON.stringify({
      type: "error",
      content: "Cannot delete this message"
    }))
    return
  }

  // Remove message
  channelData.messages.splice(messageIndex, 1)
  saveJSON(CHANNELS_FILE, channels)
  
  broadcastToChannel(clientData.currentChannel, {
    type: "message_deleted",
    messageId: messageId
  })
}

function handleAdminBanUser(ws, msg) {
  const clientData = clients.get(ws)
  if (!clientData || !clientData.isAdmin) return

  const { username } = msg
  
  if (!users[username]) {
    ws.send(JSON.stringify({
      type: "error",
      content: "User not found"
    }))
    return
  }

  // Don't ban other admins
  if (users[username].isAdmin) {
    ws.send(JSON.stringify({
      type: "error", 
      content: "Cannot ban admin users"
    }))
    return
  }

  // Add banned flag
  users[username].banned = true
  users[username].bannedBy = clientData.username
  users[username].bannedAt = getCurrentTimestamp()
  saveJSON(USERS_FILE, users)

  // Disconnect the user if online
  for (let [clientWs, userData] of clients) {
    if (userData.username === username) {
      clientWs.close()
      break
    }
  }

  broadcast({
    type: "server",
    content: `${username} has been banned by ${clientData.username}`,
    timestamp: getCurrentTimestamp()
  })
}

function handleAdminMuteUser(ws, msg) {
  const clientData = clients.get(ws)
  if (!clientData || !clientData.isAdmin) return

  const { username, duration } = msg // duration in minutes
  
  if (!users[username]) {
    ws.send(JSON.stringify({
      type: "error",
      content: "User not found"
    }))
    return
  }

  const mutedUntil = Date.now() + (duration * 60 * 1000)
  users[username].mutedUntil = mutedUntil
  users[username].mutedBy = clientData.username
  saveJSON(USERS_FILE, users)

  broadcast({
    type: "server",
    content: `${username} has been muted for ${duration} minutes by ${clientData.username}`,
    timestamp: getCurrentTimestamp()
  })
}

function handleAdminClearChat(ws, msg) {
  const clientData = clients.get(ws)
  if (!clientData || !clientData.isAdmin) return

  const { channel } = msg
  const targetChannel = channel || clientData.currentChannel
  
  if (!channels[targetChannel]) return

  channels[targetChannel].messages = []
  saveJSON(CHANNELS_FILE, channels)

  broadcastToChannel(targetChannel, {
    type: "chat_cleared",
    clearedBy: clientData.username,
    timestamp: getCurrentTimestamp()
  })
}

function cleanupInactiveUsers() {
  const cutoff = Date.now() - (INACTIVE_DAYS * 24 * 60 * 60 * 1000)
  let cleaned = 0
  
  for (const [username, userData] of Object.entries(users)) {
    if (userData.lastSeen < cutoff && !userData.isAdmin) {
      delete users[username]
      cleaned++
    }
  }
  
  if (cleaned > 0) {
    saveJSON(USERS_FILE, users)
    console.log(`Cleaned up ${cleaned} inactive users`)
  }
}

// REST API endpoints
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"))
})

app.get("/api/stats", (req, res) => {
  res.json({
    connectedUsers: clients.size,
    totalUsers: Object.keys(users).length,
    totalChannels: Object.keys(channels).length,
    publicChannels: Object.values(channels).filter(c => c.isPublic).length,
    uptime: process.uptime()
  })
})

app.get("/api/channels", (req, res) => {
  const { username } = req.query
  const userData = users[username]
  
  if (!userData) {
    return res.status(401).json({ error: "User not found" })
  }
  
  const channelList = Object.values(channels).map(channel => ({
    name: channel.name,
    isPublic: channel.isPublic,
    userCount: (channelClients.get(channel.name) || new Set()).size,
    canSee: channel.isPublic || userData.isAdmin
  })).filter(c => c.canSee)
  
  res.json(channelList)
})

app.get("/api/emojis", (req, res) => {
  // Refresh emoji list from filesystem
  const availableEmojis = loadAvailableEmojis()
  customEmojis = availableEmojis
  
  const emojis = Object.values(availableEmojis).map(emoji => ({
    id: emoji.name,
    name: emoji.name,
    url: emoji.url,
    usage: `:${emoji.name}:`
  }))
  
  res.json({ success: true, count: emojis.length, emojis })
})

// Admin endpoint to upload custom emojis
app.post("/api/upload-emoji", upload.single('emoji'), (req, res) => {
  const { username, emojiName } = req.body
  
  // Check if user is admin
  const userData = users[username]
  if (!userData || !userData.isAdmin) {
    return res.status(403).json({ error: "Admin access required" })
  }
  
  if (!req.file) {
    return res.status(400).json({ error: "No emoji file uploaded" })
  }
  
  if (!emojiName || !/^[a-zA-Z0-9_]+$/.test(emojiName)) {
    return res.status(400).json({ error: "Invalid emoji name" })
  }
  
  // Rename file to use emoji name
  const oldPath = req.file.path
  const ext = path.extname(req.file.filename)
  const newFilename = emojiName + ext
  const newPath = path.join('public/emojis', newFilename)
  
  try {
    fs.renameSync(oldPath, newPath)
    
    // Update custom emojis
    customEmojis[emojiName] = {
      name: emojiName,
      filename: newFilename,
      url: `/emojis/${newFilename}`
    }
    
    saveJSON(EMOJIS_FILE, customEmojis)
    
    res.json({
      success: true,
      emoji: {
        name: emojiName,
        url: `/emojis/${newFilename}`,
        usage: `:${emojiName}:`
      }
    })
  } catch (err) {
    console.error("Error saving emoji:", err)
    res.status(500).json({ error: "Failed to save emoji" })
  }
})

app.post("/api/signup", (req, res) => {
  const { username, password, adminKey } = req.body
  
  if (!username || !password) {
    return res.status(400).json({ error: "Username and password required" })
  }
  
  const cleanUsername = sanitizeUsername(username)
  if (cleanUsername.length < 2) {
    return res.status(400).json({ error: "Username must be at least 2 characters" })
  }
  
  if (users[cleanUsername]) {
    return res.status(409).json({ error: "Username already exists" })
  }
  
  const isAdmin = adminKey === ADMIN_SIGNUP_KEY
  
  users[cleanUsername] = {
    username: cleanUsername,
    displayName: { type: 'text', text: cleanUsername },
    password: password, // In production, hash this!
    isAdmin: isAdmin,
    color: '#93c5fd',
    created: getCurrentTimestamp(),
    lastSeen: Date.now()
  }
  
  saveJSON(USERS_FILE, users)
  
  res.json({ 
    success: true, 
    isAdmin: isAdmin,
    message: isAdmin ? "Admin account created" : "Account created"
  })
})

// watch emoji folder for changes and auto-update emojis.json
const emojiDir = path.join(__dirname, "public/emojis")

fs.watch(emojiDir, { persistent: true }, (eventType, filename) => {
  if (!filename) return
  if (!/\.(png|gif)$/i.test(filename)) return

  console.log(`Emoji folder changed: ${filename} (${eventType})`)
  
  // reload emojis from disk
  customEmojis = loadAvailableEmojis()
  
  // save updated emojis to data file
  saveJSON(EMOJIS_FILE, customEmojis)

  // optionally, broadcast update to all clients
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


app.post("/api/login", (req, res) => {
  const { username, password } = req.body
  const userData = users[username]
  
  if (!userData || userData.password !== password) {
    return res.status(401).json({ error: "Invalid credentials" })
  }
  
  userData.lastSeen = Date.now()
  saveJSON(USERS_FILE, users)
  
  res.json({
    success: true,
    userData: {
      username: userData.username,
      isAdmin: userData.isAdmin,
      color: userData.color
    }
  })
})

// WebSocket connection handling
wss.on("connection", (ws, req) => {
  console.log(`New client connected from ${req.socket.remoteAddress}`)
  
  ws.on("message", (data) => {
    try {
      const msg = JSON.parse(data.toString())
      handleMessage(ws, msg)
    } catch (err) {
      console.error("Invalid message:", data.toString())
      ws.send(JSON.stringify({
        type: "error",
        content: "Invalid message format"
      }))
    }
  })

  ws.on("close", (code, reason) => {
    const clientData = clients.get(ws)
    if (clientData) {
      if (activeUsers.get(clientData.username) === ws) {
        activeUsers.delete(clientData.username)
      }
        
      // Remove from channel
      const channelSet = channelClients.get(clientData.currentChannel)
      if (channelSet) {
        channelSet.delete(ws)
      }
      
      const logoutMessage = {
        type: "logout",
        content: clientData.username,
        user_list: getChannelUsers(clientData.currentChannel),
        timestamp: getCurrentTimestamp()
      }
      
      broadcastToChannel(clientData.currentChannel, logoutMessage)
      console.log(`${clientData.username} disconnected from ${clientData.currentChannel}`)
    }
  })

  ws.on("error", (error) => {
    console.error("WebSocket error:", error)
  })
})

function handleMessage(ws, msg) {
  switch (msg.type) {
    case "auth":
      handleAuth(ws, msg)
      break
      
    case "join_channel":
      handleJoinChannel(ws, msg)
      break
      
    case "create_channel":
      handleCreateChannel(ws, msg)
      break
      
    case "user":
      handleUserMessage(ws, msg)
      break
      
    case "typing":
      handleTypingIndicator(ws, msg)
      break
      
    case "update_color":
      handleUpdateColor(ws, msg)
      break
      
    case "ping":
      ws.send(JSON.stringify({ type: "pong" }))
      break

    case "edit_message":
      handleEditMessage(ws, msg)
      break

    case "delete_message":
      handleDeleteMessage(ws, msg)
      break

    case "admin_ban_user":
      handleAdminBanUser(ws, msg)
      break

    case "admin_mute_user":
      handleAdminMuteUser(ws, msg)
      break

    case "admin_clear_chat":
      handleAdminClearChat(ws, msg)
      break

    case "admin_execute":
      broadcast(msg)
      break
      
    default:
      ws.send(JSON.stringify({
        type: "error",
        content: "Unknown message type"
      }))
  }
}

function handleAuth(ws, msg) {
  const { username } = msg
  const userData = users[username]

  if (!userData) {
    ws.send(JSON.stringify({ type: "error", content: "User not authenticated" }))
    return
  }

  if (userData.banned) {
    ws.send(JSON.stringify({ type: "error", content: "You have been banned from this server" }))
    ws.close()
    return
  }

  // Kick previous connection if exists
  if (activeUsers.has(username)) {
    const oldWs = activeUsers.get(username)
    if (oldWs.readyState === WebSocket.OPEN) {
      oldWs.send(JSON.stringify({ type: "error", content: "Another person has signed in" }))
      oldWs.close()
    }
  }

  // mark this ws as active for username
  activeUsers.set(username, ws)

  userData.lastSeen = Date.now()

  const clientData = {
    username: username,
    isAdmin: userData.isAdmin,
    color: userData.color,
    currentChannel: 'general',
    isTyping: false
  }

  clients.set(ws, clientData)

  if (!channelClients.has('general')) channelClients.set('general', new Set())
  channelClients.get('general').add(ws)

  // send init data
  const channelData = channels['general']
  ws.send(JSON.stringify({
    type: "init",
    channel: 'general',
    history: channelData.messages.slice(-20),
    userData: { username, isAdmin: userData.isAdmin, color: userData.color },
    customEmojis: customEmojis
  }))

  broadcastToChannel('general', {
    type: "login",
    content: username,
    user_list: getChannelUsers('general'),
    timestamp: getCurrentTimestamp()
  })

  saveJSON(USERS_FILE, users)
}

function handleJoinChannel(ws, msg) {
  const clientData = clients.get(ws)
  if (!clientData) return
  
  const { channel } = msg
  const channelData = channels[channel]
  
  if (!channelData) {
    ws.send(JSON.stringify({
      type: "error",
      content: "Channel does not exist"
    }))
    return
  }
  
  if (!channelData.isPublic && !clientData.isAdmin) {
    ws.send(JSON.stringify({
      type: "error",
      content: "Access denied to private channel"
    }))
    return
  }
  
  // Leave current channel
  const oldChannelSet = channelClients.get(clientData.currentChannel)
  if (oldChannelSet) {
    oldChannelSet.delete(ws)
    broadcastToChannel(clientData.currentChannel, {
      type: "logout",
      content: clientData.username,
      user_list: getChannelUsers(clientData.currentChannel),
      timestamp: getCurrentTimestamp()
    })
  }
  
  // Join new channel
  clientData.currentChannel = channel
  if (!channelClients.has(channel)) {
    channelClients.set(channel, new Set())
  }
  channelClients.get(channel).add(ws)
  
  // Send channel data
  ws.send(JSON.stringify({
    type: "channel_switch",
    channel: channel,
    history: channelData.messages.slice(-20)
  }))
  
  // Announce join
  broadcastToChannel(channel, {
    type: "login",
    content: clientData.username,
    user_list: getChannelUsers(channel),
    timestamp: getCurrentTimestamp()
  })
}

function handleCreateChannel(ws, msg) {
  const clientData = clients.get(ws)
  if (!clientData) return
  
  const { channel, isPublic } = msg
  const channelName = channel.replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase()
  
  if (!channelName || channelName.length < 2) {
    ws.send(JSON.stringify({
      type: "error",
      content: "Invalid channel name"
    }))
    return
  }
  
  if (channels[channelName]) {
    ws.send(JSON.stringify({
      type: "error",
      content: "Channel already exists"
    }))
    return
  }
  
  channels[channelName] = {
    name: channelName,
    isPublic: !!isPublic,
    messages: [],
    created: getCurrentTimestamp(),
    createdBy: clientData.username
  }
  
  saveJSON(CHANNELS_FILE, channels)
  
  ws.send(JSON.stringify({
    type: "channel_created",
    channel: channelName
  }))
}

function handleUserMessage(ws, msg) {
    const clientData = clients.get(ws);
    if (!clientData) return;

    // Check if content exists and is a string
    if (typeof msg.content !== 'string') return;

    let content = msg.content.trim();
    // Remove the length check - allow any non-empty string
    if (content === '') return;

    // Get user data for display name
    const userData = users[clientData.username];
    if (!userData) return;

    const displayName = userData?.displayName || {
        type: 'text',
        text: clientData.username
    };

    // Create message object
    const messageData = {
        id: generateId(),
        from: clientData.username,
        displayName: displayName,
        content: sanitizeMessage(content),
        timestamp: new Date().toISOString(),
        color: msg.color || '#ffffff'
    };
    
    messageData.content = messageData.content.replace(/:([a-zA-Z0-9_]+):/g, (match, emojiName) => {
    if (customEmojis[emojiName]) {
      return `<img class="emoji" src="${customEmojis[emojiName].url}" alt=":${emojiName}:" title=":${emojiName}:" style="width: 50px; height: 50px; vertical-align: middle;">`
    }
    return match
  })

    // Get target channel
    const channelName = msg.channel || 'general';
    const channel = channels[channelName];
    
    if (!channel) {
        ws.send(JSON.stringify({
            type: 'error',
            content: 'Channel not found'
        }));
        return;
    }

    // Add message to channel history
    channel.messages.push(messageData);
    if (channel.messages.length > MAX_HISTORY) {
        channel.messages.shift();
    }

    // Save channel state
    saveJSON(CHANNELS_FILE, channels);

    // Broadcast to all clients
    const messageJson = JSON.stringify({
        type: 'message',
        channel: channelName,
        data: messageData
    });

    [...wss.clients]
        .filter(client => client.readyState === WebSocket.OPEN)
        .forEach(client => client.send(messageJson));
}

function handleTypingIndicator(ws, msg) {
  const clientData = clients.get(ws)
  if (!clientData) return
  
  clientData.isTyping = msg.isTyping
  
  const typingUsers = getChannelUsers(clientData.currentChannel)
    .filter(user => {
      for (let [clientWs, data] of clients) {
        if (data.username === user && data.isTyping && data.currentChannel === clientData.currentChannel) {
          return true
        }
      }
      return false
    })
  
  broadcastToChannel(clientData.currentChannel, {
    type: "typing",
    users: typingUsers
  }, ws)
}

function handleUpdateColor(ws, msg) {
  const clientData = clients.get(ws)
  if (!clientData) return
  
  const { color } = msg
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
    ws.send(JSON.stringify({
      type: "error",
      content: "Invalid color format"
    }))
    return
  }
  
  clientData.color = color
  users[clientData.username].color = color
  saveJSON(USERS_FILE, users)
  
  ws.send(JSON.stringify({
    type: "color_updated",
    color: color
  }))
}

function getChannelUsers(channel) {
  const channelSet = channelClients.get(channel)
  if (!channelSet) return []
  
  return Array.from(channelSet).map(ws => {
    const clientData = clients.get(ws)
    return clientData ? clientData.username : null
  }).filter(Boolean)
}

function broadcastToChannel(channel, data, excludeWs = null) {
  const channelSet = channelClients.get(channel)
  if (!channelSet) return
  
  const str = JSON.stringify(data)
  for (let client of channelSet) {
    if (client !== excludeWs && client.readyState === WebSocket.OPEN) {
      try {
        client.send(str)
      } catch (err) {
        console.error("Error sending to client:", err)
      }
    }
  }
}

function broadcast(data, excludeWs = null) {
  const str = JSON.stringify(data)
  for (let client of wss.clients) {
    if (client !== excludeWs && client.readyState === WebSocket.OPEN) {
      try {
        client.send(str)
      } catch (err) {
        console.error("Error sending to client:", err)
      }
    }
  }
}

// Cleanup inactive users every hour
setInterval(cleanupInactiveUsers, 60 * 60 * 1000)

// Run cleanup every 5 minutes for other maintenance
setInterval(() => {
  const now = Date.now()
  for (let [username, timestamps] of userRateLimits) {
    const recent = timestamps.filter(t => now - t < 60000)
    if (recent.length === 0) {
      userRateLimits.delete(username)
    } else {
      userRateLimits.set(username, recent)
    }
  }
}, 5 * 60 * 1000)

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('Shutting down gracefully...')
  broadcast({
    type: "server",
    content: "Server shutting down for maintenance",
    timestamp: getCurrentTimestamp()
  })
  
  setTimeout(() => {
    server.close(() => {
      console.log('Server closed')
      process.exit(0)
    })
  }, 1000)
})

const PORT = process.env.PORT || 1243
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
  console.log(`Admin signup key: ${ADMIN_SIGNUP_KEY}`)
})