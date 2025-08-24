const multer = require("multer")
const crypto = require("crypto")
const path = require("path")
const fs = require("fs")
const dataManager = require('../data/dataManager')
const { saveJSON } = require('../utils/fileUtils')
const { 
  MAX_USER_IMAGE_SIZE, 
  MAX_DISPLAY_IMAGE_SIZE, 
  MAX_EMOJI_SIZE,
  ALLOWED_USER_IMAGE_TYPES,
  ALLOWED_DISPLAY_IMAGE_TYPES,
  ALLOWED_EMOJI_TYPES,
  DISPLAY_IMAGE_WIDTH,
  DISPLAY_IMAGE_HEIGHT,
  EMOJIS_FILE
} = require('../config/constants')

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
  limits: { fileSize: MAX_USER_IMAGE_SIZE },
  fileFilter: (req, file, cb) => {
    cb(null, ALLOWED_USER_IMAGE_TYPES.includes(file.mimetype))
  }
})

// Configure multer for display name image uploads
const displayNameUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const uploadDir = 'public/uploads/displaynames/'
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true })
      }
      cb(null, uploadDir)
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase()
      const tempName = `temp_${crypto.randomBytes(8).toString('hex')}${ext}`
      cb(null, tempName)
    }
  }),
  limits: { fileSize: MAX_DISPLAY_IMAGE_SIZE },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_DISPLAY_IMAGE_TYPES.includes(file.mimetype)) {
      return cb(new Error('Only PNG, GIF, and JPEG images are allowed'))
    }
    cb(null, true)
  }
})

// Configure multer for emoji uploads (admin only)
const emojiUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, 'public/emojis/')
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname)
      const name = crypto.randomBytes(8).toString('hex')
      cb(null, name + ext)
    }
  }),
  limits: { fileSize: MAX_EMOJI_SIZE },
  fileFilter: (req, file, cb) => {
    cb(null, ALLOWED_EMOJI_TYPES.includes(file.mimetype))
  }
})

function setupUploadHandlers(app) {
    
  // General image upload endpoint
  app.post("/api/upload-image", userUpload.single('image'), (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" })
    }
    
    res.json({ 
      success: true,
      url: `/uploads/${req.file.filename}`,
      filename: req.file.filename
    })
  })

     // Display name text update
  app.post("/api/update-display-text", (req, res) => {
    try {
      const { username, password, displayText } = req.body
      
      if (!username) {
        return res.status(400).json({ error: "No username provided" })
      }

      if (!password) {
        return res.status(400).json({ error: "No password provided" })
      }

      if (!displayText || typeof displayText !== 'string') {
        return res.status(400).json({ error: "Display text is required" })
      }

      // Optional: Add length validation
      if (displayText.length > 50) { // Adjust limit as needed
        return res.status(400).json({ error: "Display text too long (max 50 characters)" })
      }

      const userData = dataManager.getUser(username)
      if (!userData) {
        return res.status(404).json({ error: "User not found" })
      }

      // Authenticate user with password
      if (userData.password !== password) {
        return res.status(401).json({ error: "Invalid credentials" })
      }

      // Check if user is banned
      if (userData.banned) {
        return res.status(403).json({ error: "Account banned" })
      }

      // Update user data with text display name
      const displayName = {
        type: 'text',
        text: displayText.trim()
      }
      
      dataManager.updateUser(username, { displayName })
      
      res.json({ 
        success: true, 
        displayName 
      })
    } catch (err) {
      console.error("Display text update error:", err)
      res.status(500).json({ error: "Failed to update display text" })
    }
  })

  // Display name image upload
  app.post("/api/update-display-image", displayNameUpload.single('image'), async (req, res) => {
    try {
      const { username } = req.body
      
      if (!username) {
        if (req.file) fs.unlinkSync(req.file.path)
        return res.status(400).json({ error: "No username provided" })
      }

      const userData = dataManager.getUser(username)
      if (!userData) {
        if (req.file) fs.unlinkSync(req.file.path)
        return res.status(404).json({ error: "User not found" })
      }

      if (!req.file) {
        return res.status(400).json({ error: "No image file uploaded" })
      }

      // Verify image is 88x31 using sharp
      const sharp = require('sharp')
      const image = sharp(req.file.path)
      const metadata = await image.metadata()
      
      if (metadata.width !== DISPLAY_IMAGE_WIDTH || metadata.height !== DISPLAY_IMAGE_HEIGHT) {
        fs.unlinkSync(req.file.path)
        return res.status(400).json({ 
          error: `Image must be ${DISPLAY_IMAGE_WIDTH}x${DISPLAY_IMAGE_HEIGHT} pixels` 
        })
      }

      // Generate the final filename with username
      const ext = path.extname(req.file.originalname).toLowerCase()
      const safeName = username.replace(/[^a-z0-9]/gi, '_')
      const finalFilename = `${safeName}_badge${ext}`
      const finalPath = path.join('public/uploads/displaynames/', finalFilename)

      // Move the file to its final location
      fs.renameSync(req.file.path, finalPath)

      // Update user data
      const displayName = {
        type: 'image',
        url: `/uploads/displaynames/${finalFilename}`
      }
      
      dataManager.updateUser(username, { displayName })
      
      res.json({ 
        success: true, 
        url: displayName.url 
      })
    } catch (err) {
      // Clean up the uploaded file if there was an error
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path)
      }
      console.error("Display image upload error:", err)
      res.status(500).json({ error: err.message })
    }
  })

  // Admin endpoint to upload custom emojis
  app.post("/api/upload-emoji", emojiUpload.single('emoji'), (req, res) => {
    const { username, emojiName } = req.body
    
    // Check if user is admin
    const userData = dataManager.getUser(username)
    if (!userData || !userData.isAdmin) {
      if (req.file) fs.unlinkSync(req.file.path)
      return res.status(403).json({ error: "Admin access required" })
    }
    
    if (!req.file) {
      return res.status(400).json({ error: "No emoji file uploaded" })
    }
    
    if (!emojiName || !/^[a-zA-Z0-9_]+$/.test(emojiName)) {
      fs.unlinkSync(req.file.path)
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
      dataManager.customEmojis[emojiName] = {
        name: emojiName,
        filename: newFilename,
        url: `/emojis/${newFilename}`
      }
      
      saveJSON(EMOJIS_FILE, dataManager.customEmojis)
      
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
}

module.exports = {
  setupUploadHandlers
}