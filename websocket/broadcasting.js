const WebSocket = require("ws")
const dataManager = require('../data/dataManager')

function broadcastToChannel(channelName, data, excludeWs = null) {
  const channelSet = dataManager.getChannelClients(channelName)
  if (!channelSet || channelSet.size === 0) return
  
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
  
  // Broadcast to all connected clients
  for (let [ws, clientData] of dataManager.clients) {
    if (ws !== excludeWs && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(str)
      } catch (err) {
        console.error("Error sending to client:", err)
      }
    }
  }
}

module.exports = {
  broadcastToChannel,
  broadcast
}