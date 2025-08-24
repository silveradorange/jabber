const crypto = require("crypto")
const sanitizeHtml = require('sanitize-html')
const { MAX_MESSAGE_LENGTH } = require('../config/constants')

// Import word filter
const CustomFilter = require('../config/wordfilter.js');
const wordFilter = new CustomFilter();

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
      'blurrier', 'smudge', 'mirror', 'rumble', 'shudder',
      'img', 'div' // Allow img tags and div for uploaded images
    ],
    allowedAttributes: {
      'img': ['src', 'alt', 'class', 'loading', 'onclick', 'style'],
      'div': ['class']
    },
    allowedClasses: {
      'img': ['uploaded-image', 'emoji'],
      'div': ['uploaded-image-container']
    },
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

function processEmojis(content, customEmojis) {
  return content.replace(/:([a-zA-Z0-9_]+):/g, (match, emojiName) => {
    if (customEmojis[emojiName]) {
      return `<img class="emoji" src="${customEmojis[emojiName].url}" alt=":${emojiName}:" title=":${emojiName}:" style="width: 50px; height: 50px; vertical-align: middle;">`
    }
    return match
  })
}

function processImages(content) {
  // Replace [IMAGE:url] patterns with safe HTML
  return content.replace(/\[IMAGE:([^\]]+)\]/g, (match, url) => {
    // Validate the URL is from our uploads directory
    if (!url.startsWith('/uploads/')) {
      return '[invalid image]';
    }
    
    return `<div class="uploaded-image-container">
      <img class="uploaded-image" 
           src="${url}" 
           alt="uploaded image" 
           loading="lazy"
           onclick="Uploads.openImageModal('${url}')"
           style="max-width: 100%; max-height: 300px; cursor: pointer; border-radius: 4px;">
    </div>`;
  });
}

function createMessage(from, content, displayName, color = '#ffffff', customEmojis = {}) {
  // First process images
  let processedContent = processImages(content)
  
  // Then sanitize
  const sanitizedContent = sanitizeMessage(processedContent)
  
  // Then process emojis
  const finalContent = processEmojis(sanitizedContent, customEmojis)
  
  return {
    id: generateId(),
    from,
    displayName,
    content: finalContent,
    timestamp: getCurrentTimestamp(),
    color
  }
}

module.exports = {
  generateId,
  getCurrentTimestamp,
  sanitizeMessage,
  sanitizeUsername,
  processEmojis,
  processImages,
  createMessage
}