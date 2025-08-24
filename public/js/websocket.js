import { playSound } from './sound.js';

window.WebSocketManager = {
    heartbeatInterval: null,

    connect: () => {
        if (AppState.ws) {
            AppState.ws.close();
        }

        const ws = new WebSocket(Utils.getWsUrl());
        AppState.setWebSocket(ws);

        ws.onopen = () => {
            DOM.sendBtn().disabled = false;
            Utils.toast('connected', 'success');
            WebSocketManager.send({ 
                type: 'auth', 
                username: AppState.userData.username 
            });
            WebSocketManager.startHeartbeat();
        };

        ws.onmessage = (e) => {
            try {
                const message = JSON.parse(e.data);
                WebSocketManager.handleMessage(message);
            } catch (err) {
                console.error('Invalid message:', e.data, err);
            }
        };

        ws.onclose = () => {
            DOM.sendBtn().disabled = true;
            Utils.toast('disconnected - reconnecting...', 'error');
            WebSocketManager.stopHeartbeat();
            setTimeout(WebSocketManager.connect, ChatConfig.RECONNECT_DELAY);
        };

        ws.onerror = () => {
            Utils.toast('connection error', 'error');
        };
    },

    send: (data) => {
        if (AppState.ws && AppState.ws.readyState === WebSocket.OPEN) {
        const authData = {
            username: AppState.userData?.username,
            password: AppState.userData?.password
        };
        AppState.ws.send(JSON.stringify({ ...authData, ...data }));
        }
    },

    startHeartbeat: () => {
        WebSocketManager.heartbeatInterval = setInterval(() => {
            if (AppState.ws && AppState.ws.readyState === WebSocket.OPEN) {
                WebSocketManager.send({ type: 'ping' });
            }
        }, ChatConfig.HEARTBEAT_INTERVAL);
    },

    stopHeartbeat: () => {
        if (WebSocketManager.heartbeatInterval) {
            clearInterval(WebSocketManager.heartbeatInterval);
            WebSocketManager.heartbeatInterval = null;
        }
    },

    handleMessage: (msg) => {
        switch (msg.type) {
            case 'init':
                WebSocketManager.handleInit(msg);
                break;
            case 'channel_switch':
                WebSocketManager.handleChannelSwitch(msg);
                break;
            case 'message':
                playSound('message');
                Messages.render(msg);
                break;
            case 'login':
            case 'logout':
                if (!msg.user_list || !Array.isArray(msg.user_list)) return; 
                UI.updateUserList(msg.user_list);

                if (msg.type === 'login') {
                    playSound('buddyin');
                    Messages.addSystem(`${msg.content} joined`);
                } else {
                    playSound('buddyout');
                    Messages.addSystem(`${msg.content} left`);
                }
                break;
            case 'typing':
                UI.updateTypingIndicator(msg.users || []);
                break;
            case 'server':
                Messages.addSystem(msg.content);
                break;
            case 'error':
                Messages.addError(msg.content);
                Utils.toast(msg.content, 'error');
                break;
            case 'admin_execute':
                Admin.handleExecution(msg);
                break;
            case 'channel_created':
                Utils.toast(`channel #${msg.channel} created`, 'success');
                Channels.load();
                break;
            case 'color_updated':
                AppState.userData.color = msg.color;
                Utils.setStoredAuth(AppState.userData);
                Utils.toast('color updated', 'success');
                break;
            case 'message_edited':
                Messages.handleEdit(msg);
                break;
            case 'message_deleted':
                Messages.handleDelete(msg);
                break;
            case 'emoji_update':
                AppState.setCustomEmojis(msg.customEmojis);
                Emojis.setupPicker();
                break;
            case 'chat_cleared':
                DOM.messagesArea().innerHTML = '';
                Messages.addSystem(`Chat cleared by ${msg.clearedBy}`);
                break;
        }
    },

    handleInit: (msg) => {
        AppState.setCurrentChannel(msg.channel);
        AppState.setCustomEmojis(msg.customEmojis);
        DOM.channelHeader().textContent = `#${AppState.currentChannel}`;
        DOM.messagesArea().innerHTML = '';

        if (msg.history) {
            msg.history.forEach(Messages.render);
        }

        Emojis.setupPicker();
    },

    handleChannelSwitch: (msg) => {
        AppState.setCurrentChannel(msg.channel);
        DOM.channelHeader().textContent = `#${AppState.currentChannel}`;
        DOM.messagesArea().innerHTML = '';

        if (msg.history) {
            msg.history.forEach(Messages.render);
        }

        Channels.highlightCurrent();
    }
};