// js/dom.js - DOM Element References
window.DOM = {
    // Auth modal elements
    authModal: () => Utils.$('auth_modal'),
    authTitle: () => Utils.$('auth_title'),
    authUsername: () => Utils.$('auth_username'),
    authPassword: () => Utils.$('auth_password'),
    adminKeyInput: () => Utils.$('admin_key'),
    authSubmit: () => Utils.$('auth_submit'),
    authToggle: () => Utils.$('auth_toggle'),
    
    // User info elements
    userInfo: () => Utils.$('user_info'),
    usernameDisplay: () => Utils.$('username_display'),
    adminBadge: () => Utils.$('admin_badge'),
    colorPicker: () => Utils.$('color_picker'),
    
    // Channel elements
    channelList: () => Utils.$('channel_list'),
    newChannelName: () => Utils.$('new_channel_name'),
    createChannelBtn: () => Utils.$('create_channel_btn'),
    joinChannelBtn: () => Utils.$('join_channel_btn'),
    channelHeader: () => Utils.$('channel_header'),
    
    // User list elements
    userList: () => Utils.$('user_list'),
    userCount: () => Utils.$('user_count'),
    
    // Admin panel elements
    adminPanel: () => Utils.$('admin_panel'),
    adminCode: () => Utils.$('admin_code'),
    executionScope: () => Utils.$('execution_scope'),
    executeBtn: () => Utils.$('execute_btn'),
    adminTargetUser: () => Utils.$('admin_target_user'),
    banUserBtn: () => Utils.$('ban_user_btn'),
    muteUserBtn: () => Utils.$('mute_user_btn'),
    clearChatBtn: () => Utils.$('clear_chat_btn'),
    kickUserBtn: () => Utils.$('kick_user_btn'),
    muteDuration: () => Utils.$('mute_duration'),
    emojiFile: () => Utils.$('emoji_file'),
    emojiName: () => Utils.$('emoji_name'),
    
    // Chat area elements
    messagesArea: () => Utils.$('messages'),
    typingIndicator: () => Utils.$('typing'),
    messageInput: () => Utils.$('message_input'),
    sendBtn: () => Utils.$('send_btn'),
    
    // Emoji and media elements
    emojiBtn: () => Utils.$('emoji_btn'),
    emojiPicker: () => Utils.$('emoji_picker'),
    emojiGrid: () => Utils.$('emoji_grid'),
    imageBtn: () => Utils.$('image_btn'),
    imageFile: () => Utils.$('image_file'),

    authModal: () => Utils.$('auth_modal'),
    authTitle: () => Utils.$('auth_title'),
    authUsername: () => Utils.$('auth_username'),
    authPassword: () => Utils.$('auth_password'),
    adminKeyInput: () => Utils.$('admin_key'),
    authSubmit: () => Utils.$('auth_submit'),
    authToggle: () => Utils.$('auth_toggle'),
    
    // Helper methods
    getChannelTypeValue: () => {
        const checked = document.querySelector('input[name="channel_type"]:checked');
        return checked ? checked.value : 'public';
    },
    
    clearMessageInput: () => {
        DOM.messageInput().value = '';
        DOM.sendBtn().disabled = true;
    },
    
    focusMessageInput: () => {
        DOM.messageInput().focus();
    }
};