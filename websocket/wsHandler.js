const WebSocket = require("ws")
const dataManager = require('../data/dataManager')
const messageHandlers = require('./messageHandlers')
const { broadcastToChannel } = require('./broadcasting')
const { getCurrentTimestamp } = require('../utils/messageUtils')

function setupWebSocket(server) {
  const wss = new WebSocket.Server({ server })
  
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
      const clientData = dataManager.removeClient(ws)
      if (clientData) {
        const logoutMessage = {
          type: "logout",
          content: clientData.username,
          user_list: dataManager.getChannelUsers(clientData.currentChannel),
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

  return wss
}

function handleMessage(ws, msg) {
  const handler = messageHandlers[msg.type]
  if (handler) {
    handler(ws, msg)
  } else {
    ws.send(JSON.stringify({
      type: "error",
      content: "Unknown message type"
    }))
  }
}

module.exports = {
  setupWebSocket
}