// js/utils.js - Utility Functions
window.Utils = {
    // DOM shortcuts
    $: (id) => document.getElementById(id),
    
    el: (tag, className) => {
        const element = document.createElement(tag);
        if (className) element.className = className;
        return element;
    },
    
    // Time formatting
    formatTime: (iso) => new Date(iso).toLocaleTimeString([], {
        hour: '2-digit', 
        minute: '2-digit'
    }),
    
    // Toast notifications
    toast: (message, type = '') => {
        const toastEl = Utils.el('div', `toast ${type}`);
        toastEl.textContent = message;
        Utils.$('toasts').appendChild(toastEl);
        setTimeout(() => toastEl.remove(), ChatConfig.TOAST_DURATION);
    },
    
    // WebSocket URL generation
    getWsUrl: () => {
        const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${protocol}//${location.host}`;
    },
    
    // Storage helpers
    getStoredAuth: () => {
        try {
            return JSON.parse(localStorage.getItem('chat.auth') || '{}');
        } catch (err) {
            localStorage.removeItem('chat.auth');
            return {};
        }
    },
    
    setStoredAuth: (userData) => {
        localStorage.setItem('chat.auth', JSON.stringify(userData));
    },
    
    // Validation helpers
    isValidChannelName: (name) => {
        return name && name.trim().length > 0 && name.length <= 20;
    },
    
    isValidEmojiName: (name) => {
        return /^[a-zA-Z0-9_]+$/.test(name);
    },
    
    // Text processing
    escapeHtml: (text) => {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    },
    
    // Custom emoji parsing
    parseCustomEmojis: (text, customEmojis) => {
        return text.replace(/:([a-zA-Z0-9_]+):/g, (match, name) => {
            if (customEmojis[name]) {
                return `<img src="/emojis/${customEmojis[name].filename}" alt=":${name}:" class="emoji">`;
            }
            return match;
        });
    }
};

export function formatMessage(text) {
    // Custom effects with shorthand
    const customTags = {
        rb: 'rainbow',
        rainbow: 'rainbow',
        sh: 'shudder',
        shudder: 'shudder',
        sp: 'sparkle',
        sparkle: 'sparkle',
        bl: 'blur',
        blur: 'blur',
        blr: 'blurrier',
        blurrier: 'blurrier',
        sm: 'smudge',
        smudge: 'smudge',
        mi: 'mirror',
        mirror: 'mirror',
        ru: 'rumble',
        rumble: 'rumble'
    }

    // Replace custom tags & shorthands
    for (const [abbr, tag] of Object.entries(customTags)) {
        const regex = new RegExp(`\\[${abbr}\\](.*?)\\[\\/${abbr}\\]`, 'gi')
        text = text.replace(regex, `<${tag}>$1</${tag}>`)
    }

    // Markdown-style formatting
    text = text.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>') // Bold
    text = text.replace(/\*(.*?)\*/g, '<i>$1</i>') // Italic

    return text
}

export const Utils = window.Utils;