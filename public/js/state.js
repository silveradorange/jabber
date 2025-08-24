window.AppState = {

    ws: null,

    isAuthenticated: false,
    userData: null,

    currentChannel: 'general',
    customEmojis: {},
    channels: [],

    typingTimer: null,
    isTyping: false,
    editingMessageId: null,

    isAdmin: () => AppState.userData?.isAdmin || false,

    setUserData: (userData) => {
        AppState.userData = userData;
        AppState.isAuthenticated = !!userData;
        Utils.setStoredAuth(userData);
    },

    setCurrentChannel: (channel) => {
        AppState.currentChannel = channel;
    },

    setCustomEmojis: (emojis) => {
        AppState.customEmojis = emojis || {};
    },

    setChannels: (channels) => {
        AppState.channels = channels || [];
    },

    setWebSocket: (ws) => {
        AppState.ws = ws;
    },

    setTyping: (isTyping) => {
        AppState.isTyping = isTyping;
        if (AppState.typingTimer) {
            clearTimeout(AppState.typingTimer);
        }
    },

    setEditingMessage: (messageId) => {
        AppState.editingMessageId = messageId;
    },

    reset: () => {
        AppState.ws = null;
        AppState.isAuthenticated = false;
        AppState.userData = null;
        AppState.currentChannel = 'general';
        AppState.customEmojis = {};
        AppState.channels = [];
        AppState.typingTimer = null;
        AppState.isTyping = false;
        AppState.editingMessageId = null;
    }
};
export const AppState = window.AppState;