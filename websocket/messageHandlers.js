const WebSocket = require("ws")
const dataManager = require('../data/dataManager')
const { broadcastToChannel, broadcast } = require('./broadcasting')
const { getCurrentTimestamp, createMessage } = require('../utils/messageUtils')

function handleAuth(ws, msg) {
  const { username } = msg
  const userData = dataManager.getUser(username)

  if (!userData) {
    ws.send(JSON.stringify({ type: "error", content: "User not authenticated" }))
    return
  }

  if (userData.banned) {
    ws.send(JSON.stringify({ type: "error", content: "You have been banned from this server" }))
    ws.close()
    return
  }

  // Update last seen
  dataManager.updateUser(username, { lastSeen: Date.now() })

  const clientData = {
    username: username,
    isAdmin: userData.isAdmin,
    color: userData.color,
    currentChannel: 'general',
    isTyping: false
  }

  dataManager.addClient(ws, clientData)

  // Send init data
  const channelData = dataManager.getChannel('general')
  ws.send(JSON.stringify({
    type: "init",
    channel: 'general',
    history: channelData.messages.slice(-20),
    userData: { username, isAdmin: userData.isAdmin, color: userData.color },
    customEmojis: dataManager.customEmojis
  }))

  broadcastToChannel('general', {
    type: "login",
    content: username,
    user_list: dataManager.getChannelUsers('general'),
    timestamp: getCurrentTimestamp()
  })
}

function handleJoinChannel(ws, msg) {
  const clientData = dataManager.clients.get(ws)
  if (!clientData) return
  
  const { channel } = msg
  const channelData = dataManager.getChannel(channel)
  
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
  const oldChannel = clientData.currentChannel
  dataManager.removeFromChannel(ws, oldChannel)
  broadcastToChannel(oldChannel, {
    type: "logout",
    content: clientData.username,
    user_list: dataManager.getChannelUsers(oldChannel),
    timestamp: getCurrentTimestamp()
  })
  
  // Join new channel
  clientData.currentChannel = channel
  dataManager.addToChannel(ws, channel)
  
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
    user_list: dataManager.getChannelUsers(channel),
    timestamp: getCurrentTimestamp()
  })
}

function handleCreateChannel(ws, msg) {
  const clientData = dataManager.clients.get(ws)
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
  
  if (dataManager.getChannel(channelName)) {
    ws.send(JSON.stringify({
      type: "error",
      content: "Channel already exists"
    }))
    return
  }
  
  dataManager.createChannel(channelName, isPublic, clientData.username)
  
  ws.send(JSON.stringify({
    type: "channel_created",
    channel: channelName
  }))
}

function handleUserMessage(ws, msg) {
  const clientData = dataManager.clients.get(ws)
  if (!clientData) return

  // Check if content exists and is a string
  if (typeof msg.content !== 'string') return

  let content = msg.content.trim()
  if (content === '') return

  // Check rate limiting
  if (dataManager.isRateLimited(clientData.username)) {
    ws.send(JSON.stringify({
      type: "error",
      content: "Rate limit exceeded. Please slow down."
    }))
    return
  }

  // Get user data for display name
  const userData = dataManager.getUser(clientData.username)
  if (!userData) return

  // Check if user is muted
  if (userData.mutedUntil && Date.now() < userData.mutedUntil) {
    ws.send(JSON.stringify({
      type: "error",
      content: "You are currently muted"
    }))
    return
  }

  const displayName = userData.displayName || {
    type: 'text',
    text: clientData.username
  }

  // Create message
  const messageData = createMessage(
    clientData.username,
    content,
    displayName,
    msg.color || clientData.color,
    dataManager.customEmojis
  )

  // Get target channel
  const channelName = clientData.currentChannel
  const channel = dataManager.getChannel(channelName)
  
  if (!channel) {
    ws.send(JSON.stringify({
      type: 'error',
      content: 'Channel not found'
    }))
    return
  }

  // Add message to channel
  dataManager.addMessage(channelName, messageData)

  // Broadcast message to all clients in the channel
  broadcastToChannel(channelName, {
    type: 'message',
    channel: channelName,
    data: messageData
  })
}

function handleTypingIndicator(ws, msg) {
  const clientData = dataManager.clients.get(ws)
  if (!clientData) return
  
  clientData.isTyping = msg.isTyping
  
  const typingUsers = dataManager.getChannelUsers(clientData.currentChannel)
    .filter(user => {
      for (let [clientWs, data] of dataManager.clients) {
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
  const clientData = dataManager.clients.get(ws)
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
  dataManager.updateUser(clientData.username, { color })
  
  ws.send(JSON.stringify({
    type: "color_updated",
    color: color
  }))
}

function handlePing(ws, msg) {
  ws.send(JSON.stringify({ type: "pong" }))
}

// Admin functions
function handleEditMessage(ws, msg) {
  const clientData = dataManager.clients.get(ws)
  if (!clientData) return

  const { messageId, newContent } = msg
  const channelData = dataManager.getChannel(clientData.currentChannel)
  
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
  message.content = require('../utils/messageUtils').sanitizeMessage(newContent)
  message.edited = true
  message.editedAt = getCurrentTimestamp()
  
  dataManager.saveChannels()
  
  broadcastToChannel(clientData.currentChannel, {
    type: "message_edited",
    messageId: messageId,
    newContent: message.content,
    edited: true,
    editedAt: message.editedAt
  })
}

function handleDeleteMessage(ws, msg) {
  const clientData = dataManager.clients.get(ws)
  if (!clientData) return

  const { messageId } = msg
  const channelData = dataManager.getChannel(clientData.currentChannel)
  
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
  dataManager.saveChannels()
  
  broadcastToChannel(clientData.currentChannel, {
    type: "message_deleted",
    messageId: messageId
  })
}

function handleAdminBanUser(ws, msg) {
  const clientData = dataManager.clients.get(ws)
  if (!clientData || !clientData.isAdmin) return

  const { username } = msg
  
  const targetUser = dataManager.getUser(username)
  if (!targetUser) {
    ws.send(JSON.stringify({
      type: "error",
      content: "User not found"
    }))
    return
  }

  // Don't ban other admins
  if (targetUser.isAdmin) {
    ws.send(JSON.stringify({
      type: "error", 
      content: "Cannot ban admin users"
    }))
    return
  }

  // Add banned flag
  dataManager.updateUser(username, {
    banned: true,
    bannedBy: clientData.username,
    bannedAt: getCurrentTimestamp()
  })

  // Disconnect the user if online
  for (let [clientWs, userData] of dataManager.clients) {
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
  const clientData = dataManager.clients.get(ws)
  if (!clientData || !clientData.isAdmin) return

  const { username, duration } = msg // duration in minutes
  
  if (!dataManager.getUser(username)) {
    ws.send(JSON.stringify({
      type: "error",
      content: "User not found"
    }))
    return
  }

  const mutedUntil = Date.now() + (duration * 60 * 1000)
  dataManager.updateUser(username, {
    mutedUntil,
    mutedBy: clientData.username
  })

  broadcast({
    type: "server",
    content: `${username} has been muted for ${duration} minutes by ${clientData.username}`,
    timestamp: getCurrentTimestamp()
  })
}

function handleAdminClearChat(ws, msg) {
  const clientData = dataManager.clients.get(ws)
  if (!clientData || !clientData.isAdmin) return

  const { channel } = msg
  const targetChannel = channel || clientData.currentChannel
  
  const channelData = dataManager.getChannel(targetChannel)
  if (!channelData) return

  channelData.messages = []
  dataManager.saveChannels()

  broadcastToChannel(targetChannel, {
    type: "chat_cleared",
    clearedBy: clientData.username,
    timestamp: getCurrentTimestamp()
  })
}

function handleAdminExecute(ws, msg) {
  const clientData = dataManager.clients.get(ws)
  if (!clientData || !clientData.isAdmin) return
  
  broadcast(msg)
}

// Export all handlers
module.exports = {
  auth: handleAuth,
  join_channel: handleJoinChannel,
  create_channel: handleCreateChannel,
  user: handleUserMessage,
  typing: handleTypingIndicator,
  update_color: handleUpdateColor,
  ping: handlePing,
  edit_message: handleEditMessage,
  delete_message: handleDeleteMessage,
  admin_ban_user: handleAdminBanUser,
  admin_mute_user: handleAdminMuteUser,
  admin_clear_chat: handleAdminClearChat,
  admin_execute: handleAdminExecute,
}