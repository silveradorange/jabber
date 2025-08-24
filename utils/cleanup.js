const dataManager = require('../data/dataManager')

function startCleanupTasks() {
  // Cleanup inactive users every hour
  setInterval(() => {
    console.log('Running inactive user cleanup...')
    dataManager.cleanupInactiveUsers()
  }, 60 * 60 * 1000)

  // Cleanup rate limits every 5 minutes
  setInterval(() => {
    console.log('Running rate limit cleanup...')
    dataManager.cleanupRateLimits()
  }, 5 * 60 * 1000)

  // Cleanup WebSocket connections every 30 seconds
  setInterval(() => {
    cleanupDeadConnections()
  }, 30 * 1000)

  setInterval(() => {
    console.log('Running inactive channel cleanup...')
    dataManager.cleanupChannels()
  }, 60 * 60 * 1000)

  dataManager.cleanupChannels()

  console.log('Cleanup tasks started')
}

function cleanupDeadConnections() {
  let cleaned = 0
  
  // Clean up dead client connections
  for (let [ws, clientData] of dataManager.clients) {
    if (ws.readyState === 3) { // WebSocket.CLOSED = 3
      dataManager.removeClient(ws)
      cleaned++
    }
  }
  
  // Clean up empty channel sets
  for (let [channelName, clientSet] of dataManager.channelClients) {
    const validClients = new Set()
    for (let ws of clientSet) {
      if (ws.readyState === 1) { // WebSocket.OPEN = 1
        validClients.add(ws)
      } else {
        cleaned++
      }
    }
    dataManager.channelClients.set(channelName, validClients)
  }
  
  if (cleaned > 0) {
    console.log(`Cleaned up ${cleaned} dead connections`)
  }
}

module.exports = {
  startCleanupTasks,
  cleanupDeadConnections
}