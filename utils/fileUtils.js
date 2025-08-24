const fs = require("fs")
const path = require("path")
const { REQUIRED_DIRS } = require('../config/constants')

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

function ensureDirectories() {
  REQUIRED_DIRS.forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
      console.log(`Created directory: ${dir}`)
    }
  })
}

function loadAvailableEmojis() {
  const emojiDir = path.join(process.cwd(), "public/emojis")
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

module.exports = {
  loadJSON,
  saveJSON,
  ensureDirectories,
  loadAvailableEmojis
}