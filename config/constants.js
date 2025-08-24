module.exports = {
  // File paths
  USERS_FILE: 'data/users.json',
  CHANNELS_FILE: 'data/channels.json',
  EMOJIS_FILE: 'data/emojis.json',
  
  // System limits
  MAX_HISTORY: 100,
  MAX_MESSAGE_LENGTH: 2000,
  RATE_LIMIT: 50,
  INACTIVE_DAYS: 14,
  MAX_EMOJI_SIZE: 1024 * 1024, // 1MB
  MAX_USER_IMAGE_SIZE: 5 * 1024 * 1024, // 5MB
  MAX_DISPLAY_IMAGE_SIZE: 1024 * 1024, // 1MB
  
  // Admin configuration
  ADMIN_SIGNUP_KEY: process.env.ADMIN_KEY || "GqK25£1|p[3/",
  
  // Directories
  REQUIRED_DIRS: ['data', 'public', 'public/emojis', 'public/uploads', 'public/uploads/displaynames'],
  
  // Allowed file types
  ALLOWED_USER_IMAGE_TYPES: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'],
  ALLOWED_EMOJI_TYPES: ['image/png', 'image/gif'],
  ALLOWED_DISPLAY_IMAGE_TYPES: ['image/png', 'image/gif', 'image/jpeg'],
  
  // Display name image requirements
  DISPLAY_IMAGE_WIDTH: 88,
  DISPLAY_IMAGE_HEIGHT: 31
}