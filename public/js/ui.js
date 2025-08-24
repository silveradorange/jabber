import { Utils } from './utils.js';
import { AppState } from './state.js';

window.UI = {
    init: () => {

    },

    initializeChat: () => {
        DOM.userInfo().style.display = 'block';
        UI.updateUserDisplay();

        if (AppState.isAdmin()) {
            DOM.adminBadge().style.display = 'inline';
            DOM.adminPanel().style.display = 'block';
        }

        Emojis.setupPicker();
        WebSocketManager.connect();
        Channels.load();
        Settings.init(); 

        if (AppState.isAdmin()) {
            Admin.init();
        }
    },

    updateUserDisplay: () => {
        const userData = AppState.userData;
        if (!userData) return;

        DOM.usernameDisplay().textContent = userData.username;
        DOM.colorPicker().value = userData.color || '#ffffff';
    },

    updateUserList: (users) => {
        const userList = DOM.userList();
        const userCount = DOM.userCount();

        userList.innerHTML = '';
        userCount.textContent = users.length;

        users.forEach(username => {
            const userEl = Utils.el('div', 'user-item');
            userEl.textContent = username;

            if (username === AppState.userData?.username) {
                userEl.style.fontWeight = 'bold';
            }

            userList.appendChild(userEl);
        });
    },

    updateTypingIndicator: (users) => {
        const indicator = DOM.typingIndicator();

        if (users.length === 0) {
            indicator.textContent = '';
        } else if (users.length === 1) {
            indicator.textContent = `${users[0]} is typing...`;
        } else {
            indicator.textContent = `${users.join(', ')} are typing...`;
        }
    },

    showModal: (modalId) => {
        const modal = Utils.$(modalId);
        if (modal) {
            modal.classList.add('active');
        }
    },

    hideModal: (modalId) => {
        const modal = Utils.$(modalId);
        if (modal) {
            modal.classList.remove('active');
        }
    },

    toggleSidebar: () => {

        const sidebar = document.querySelector('.sidebar');
        if (sidebar) {
            sidebar.classList.toggle('collapsed');
        }
    },

    focusMessageInput: () => {
        DOM.focusMessageInput();
    },

    requestNotificationPermission: async () => {
        if ('Notification' in window && Notification.permission === 'default') {
            return await Notification.requestPermission();
        }
        return Notification.permission;
    },

    showNotification: (title, options = {}) => {
        if ('Notification' in window && Notification.permission === 'granted') {
            return new Notification(title, {
                icon: '/favicon.ico',
                ...options
            });
        }
    },

    adjustLayout: () => {

        const isMobile = window.innerWidth <= 768;
        const sidebar = document.querySelector('.sidebar');
        const chatContainer = document.querySelector('.chat-container');

        if (isMobile) {
            sidebar?.classList.add('mobile');
            chatContainer?.classList.add('mobile');
        } else {
            sidebar?.classList.remove('mobile');
            chatContainer?.classList.remove('mobile');
        }
    },

    scrollToBottom: (container) => {
        if (container) {
            container.scrollTop = container.scrollHeight;
        }
    },

    smoothScrollToBottom: (container) => {
        if (container) {
            container.scrollTo({
                top: container.scrollHeight,
                behavior: 'smooth'
            });
        }
    },

    showLoading: (element, text = 'Loading...') => {
        if (element) {
            element.classList.add('loading');
            const originalContent = element.innerHTML;
            element.dataset.originalContent = originalContent;
            element.innerHTML = `<span class="loading-spinner"></span> ${text}`;
        }
    },

    hideLoading: (element) => {
        if (element && element.classList.contains('loading')) {
            element.classList.remove('loading');
            const originalContent = element.dataset.originalContent;
            if (originalContent) {
                element.innerHTML = originalContent;
                delete element.dataset.originalContent;
            }
        }
    },

    highlightElement: (element, duration = 2000) => {
        if (element) {
            element.classList.add('highlighted');
            setTimeout(() => {
                element.classList.remove('highlighted');
            }, duration);
        }
    },

    announceToScreenReader: (message) => {
        const announcement = document.createElement('div');
        announcement.setAttribute('aria-live', 'polite');
        announcement.setAttribute('aria-atomic', 'true');
        announcement.style.position = 'absolute';
        announcement.style.left = '-10000px';
        announcement.style.width = '1px';
        announcement.style.height = '1px';
        announcement.style.overflow = 'hidden';
        announcement.textContent = message;

        document.body.appendChild(announcement);
        setTimeout(() => {
            document.body.removeChild(announcement);
        }, 1000);
    }
};

window.addEventListener('resize', UI.adjustLayout);
window.addEventListener('load', UI.adjustLayout);