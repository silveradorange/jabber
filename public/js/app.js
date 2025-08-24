window.ChatApp = {
    init: () => {
        Auth.init();
        Messages.init();
        Channels.init();
        Emojis.init();
        Uploads.init();
        UI.init();

        ChatApp.bindGlobalEvents();

        ChatApp.setupErrorHandling();
    },

    bindGlobalEvents: () => {

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                console.log('Page hidden - pausing activity');
            } else {
                console.log('Page visible - resuming activity');

            }
        });

        window.addEventListener('beforeunload', () => {
            if (AppState.ws && AppState.ws.readyState === WebSocket.OPEN) {
                AppState.ws.close();
            }
        });

        window.addEventListener('focus', () => {
            DOM.focusMessageInput();
        });

        document.addEventListener('keydown', (e) => {

            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                if (DOM.messageInput().value.trim()) {
                    Messages.send();
                }
                e.preventDefault();
            }

            if (e.key === 'Escape') {
                DOM.emojiPicker().classList.remove('active');

            }
        });
    },

    setupErrorHandling: () => {

        window.addEventListener('error', (e) => {
            console.error('Global error:', e.error);
            Utils.toast('An error occurred', 'error');
        });

        window.addEventListener('unhandledrejection', (e) => {
            console.error('Unhandled promise rejection:', e.reason);
            e.preventDefault(); 
        });
    },

    debug: {
        getState: () => AppState,
        getDOM: () => DOM,
        sendMessage: (content) => WebSocketManager.send({ type: 'user', content }),
        clearChat: () => DOM.messagesArea().innerHTML = '',
        reconnect: () => WebSocketManager.connect(),
        toggleDebug: () => {
            document.body.classList.toggle('debug-mode');
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    ChatApp.init();
});

window.addEventListener('load', () => {
    if (!AppState.isAuthenticated && !DOM.authModal().classList.contains('active')) {
        Auth.checkStoredAuth();
    }
});

if (typeof window !== 'undefined') {
    window.Chat = ChatApp;
}