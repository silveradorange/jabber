import { playSound } from './sound.js';
import {Emojis} from './emojis.js';

window.Messages = {
    init: () => {
        Messages.bindEvents();
    },

    bindEvents: () => {
        DOM.messageInput().addEventListener('input', Messages.handleInput);
        DOM.messageInput().addEventListener('keypress', Messages.handleKeypress);
        DOM.sendBtn().addEventListener('click', Messages.send);
        DOM.colorPicker().addEventListener('change', Messages.handleColorChange);
    },

    handleInput: () => {
        const isEmpty = !DOM.messageInput().value.trim();
        DOM.sendBtn().disabled = isEmpty;

        if (!isEmpty && !AppState.isTyping) {
            AppState.setTyping(true);
            WebSocketManager.send({ type: 'typing', isTyping: true });
        } else if (isEmpty && AppState.isTyping) {
            AppState.setTyping(false);
            WebSocketManager.send({ type: 'typing', isTyping: false });
        }

        if (AppState.typingTimer) {
            clearTimeout(AppState.typingTimer);
        }

        AppState.typingTimer = setTimeout(() => {
            if (AppState.isTyping) {
                AppState.setTyping(false);
                WebSocketManager.send({ type: 'typing', isTyping: false });
            }
        }, ChatConfig.TYPING_TIMEOUT);
    },

    handleKeypress: (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            Messages.send();
        }
    },

    send: () => {
        const content = DOM.messageInput().value;
        if (content === undefined || !AppState.isAuthenticated) return;

        if (content.length > ChatConfig.MAX_MESSAGE_LENGTH) {
            Utils.toast('message too long', 'error');
            return;
        }

        WebSocketManager.send({ 
            type: 'user', 
            content: content 
        });

        DOM.clearMessageInput();

        if (AppState.isTyping) {
            AppState.setTyping(false);
            WebSocketManager.send({ type: 'typing', isTyping: false });
        }
    },

    handleColorChange: () => {
        const color = DOM.colorPicker().value;
        WebSocketManager.send({ type: 'update_color', color: color });
    },

    render: (msg) => {

        const messageData = msg.data || msg;

        if (!messageData.content || !messageData.from || !messageData.timestamp) {
            console.error('Invalid message data:', messageData);
            return;
        }

        const messageEl = Utils.el('div', 'message');
        messageEl.dataset.messageId = messageData.id;
        messageEl.dataset.author = messageData.from;
        messageEl.dataset.timestamp = messageData.timestamp;
        messageEl.dataset.displayType = messageData.displayName?.type || 'text';

        const shouldGroup = Messages.shouldGroupMessage(messageData);

        if (shouldGroup) {
            messageEl.classList.add('grouped');
        } else {
            messageEl.classList.add('new-user');

            const meta = Utils.el('div', 'message-meta');
            const author = Utils.el('span', 'message-author');

            const displayName = messageData.displayName || {
                type: 'text',
                text: messageData.from
            };

            if (displayName.type === 'image' && displayName.url) {
                const img = Utils.el('img', 'display-badge');
                img.src = displayName.url;
                img.alt = messageData.from;
                img.title = messageData.from;
                img.width = 88;
                img.height = 31;
                img.loading = 'lazy';
                img.onerror = () => {

                    author.textContent = messageData.from;
                };
                author.appendChild(img);
            } else {

                const displayText = typeof displayName === 'string' ? 
                    displayName : displayName.text || messageData.from;
                author.textContent = displayText;
                author.title = messageData.from;
            }

            author.style.color = messageData.color || '#fff';

            const time = Utils.el('span', 'message-time');
            time.textContent = Utils.formatTime(messageData.timestamp);

            meta.appendChild(author);
            meta.appendChild(time);
            messageEl.appendChild(meta);
        }

        const content = Utils.el('div', 'message-content');

        let processedContent = messageData.content;

        if (typeof Uploads !== 'undefined' && Uploads.processImageContent) {
            processedContent = Uploads.processImageContent(processedContent);
        }

        let formattedContent = processedContent
            .replace(/\*\*(.*?)\*\*/g, '<b>$1</b>') 
            .replace(/\*(.*?)\*/g, '<i>$1</i>') 
            .replace(/\[rb\](.*?)\[\/rb\]/g, '<span class="rainbow-text">$1</span>') 
            .replace(/\[rainbow\](.*?)\[\/rainbow\]/g, '<span class="rainbow-text">$1</span>'); 

        content.innerHTML = formattedContent;

        if (typeof twemoji !== 'undefined') {
            twemoji.parse(content, {
                folder: 'svg',
                ext: '.svg',
                className: 'emoji'
            });
        }

        const actions = Messages.createActionButtons(messageData);
        messageEl.appendChild(actions);
        

        messageEl.appendChild(content);

        if (messageData.isAdmin) messageEl.classList.add('admin-message');
        if (messageData.edited) messageEl.classList.add('edited');

        if (messageData.from !== AppState.userData?.username) {
            playSound('receive');
        }

        DOM.messagesArea().appendChild(messageEl);

        Messages.scrollToBottomExpectingImage(messageEl);

        messageEl.querySelectorAll('img.emoji').forEach(img => {

            img.addEventListener('click', () => {
                img.classList.add('emoji-squish');
                setTimeout(() => img.classList.remove('emoji-squish'), 150);

                const alt = img.getAttribute('alt');
                const match = alt.match(/^:([a-zA-Z0-9_]+):$/);
                if (match) {
                    Emojis.insert(`:${match[1]}:`);
                }
            });
        });

        messageEl.querySelectorAll('img.uploaded-image').forEach(img => {
            img.addEventListener('click', (e) => {
                e.preventDefault();
                if (typeof Uploads !== 'undefined' && Uploads.openImageModal) {
                    Uploads.openImageModal(img.src);
                }
            });

            img.addEventListener('load', () => {
                Messages.scrollToBottom();
            });
        });
    },

    shouldGroupMessage: (msg) => {
        const messagesArea = DOM.messagesArea();
        const lastMessage = messagesArea.lastElementChild;

        if (!lastMessage || !lastMessage.classList.contains('message')) {
            return false;
        }

        if (lastMessage.classList.contains('system') || lastMessage.classList.contains('error')) {
            return false;
        }

        const prevAuthor = lastMessage.dataset.author;
        if (!prevAuthor || prevAuthor !== msg.from) {
            return false;
        }

        const prevTime = lastMessage.dataset.timestamp;
        if (prevTime) {
            const timeDiff = new Date(msg.timestamp) - new Date(prevTime);
            if (timeDiff > 5 * 60 * 1000) { 
                return false;
            }
        }

        return true;
    },

    createActionButtons: (msg) => {
        const actions = Utils.el('div', 'message-actions');

        if (msg.from === AppState.userData?.username || AppState.isAdmin()) {
            const editBtn = Utils.el('button', 'action-btn');
            editBtn.textContent = 'edit';
            editBtn.onclick = () => Messages.startEdit(msg.id, msg.content);
            actions.appendChild(editBtn);
        }

        if (msg.from === AppState.userData?.username || AppState.isAdmin()) {
            const deleteBtn = Utils.el('button', 'action-btn');
            deleteBtn.textContent = 'del';
            deleteBtn.onclick = () => Messages.delete(msg.id);
            actions.appendChild(deleteBtn);
        }

        const replyBtn = Utils.el('button', 'action-btn');
        replyBtn.textContent = 'reply';
        replyBtn.onclick = () => {
            const messageInput = DOM.messageInput();
            const text = messageInput.value;

            let preview = msg.content.substring(0, 24);
            if (msg.content.length > 24) preview += "...";

            messageInput.value = `*Reply to* **${msg.from}**: ${preview}\n\n` + text;
            messageInput.focus();
        };
        actions.appendChild(replyBtn);


        return actions;
    },

    startEdit: (messageId, currentContent) => {
        if (AppState.editingMessageId) return; 

        AppState.setEditingMessage(messageId);
        const messageEl = document.querySelector(`[data-message-id="${messageId}"]`);
        const contentEl = messageEl.querySelector('.message-content');

        let editContent = currentContent
            .replace(/<[^>]*>/g, '') 
            .replace(/\[IMAGE:[^\]]+\]/g, '[image]'); 

        const textarea = Utils.el('textarea');
        textarea.value = editContent;
        textarea.style.width = '100%';
        textarea.style.minHeight = '40px';
        textarea.style.background = '#222';
        textarea.style.color = '#fff';
        textarea.style.border = '1px solid #666';
        textarea.style.padding = '4px';

        const saveBtn = Utils.el('button', 'action-btn');
        saveBtn.textContent = 'save';
        saveBtn.onclick = () => Messages.saveEdit(messageId, textarea.value);

        const cancelBtn = Utils.el('button', 'action-btn');
        cancelBtn.textContent = 'cancel';
        cancelBtn.onclick = () => Messages.cancelEdit(messageId, currentContent);

        contentEl.innerHTML = '';
        contentEl.appendChild(textarea);
        contentEl.appendChild(saveBtn);
        contentEl.appendChild(cancelBtn);
        textarea.focus();
    },

    saveEdit: (messageId, newContent) => {
        if (!newContent.trim()) {
            Utils.toast('message cannot be empty', 'error');
            return;
        }

        WebSocketManager.send({
            type: 'edit_message',
            messageId: messageId,
            newContent: newContent.trim()
        });

        AppState.setEditingMessage(null);
    },

    cancelEdit: (messageId, originalContent) => {
        const messageEl = document.querySelector(`[data-message-id="${messageId}"]`);
        const contentEl = messageEl.querySelector('.message-content');

        let processedContent = originalContent;
        if (typeof Uploads !== 'undefined' && Uploads.processImageContent) {
            processedContent = Uploads.processImageContent(processedContent);
        }

        contentEl.innerHTML = processedContent;
        AppState.setEditingMessage(null);
    },

    delete: (messageId) => {
        if (!confirm('Delete this message?')) return;
        WebSocketManager.send({ type: 'delete_message', messageId: messageId });
    },

    handleEdit: (msg) => {
        const editedEl = document.querySelector(`[data-message-id="${msg.messageId}"]`);
        if (editedEl) {
            const contentEl = editedEl.querySelector('.message-content');

            let processedContent = msg.newContent;
            if (typeof Uploads !== 'undefined' && Uploads.processImageContent) {
                processedContent = Uploads.processImageContent(processedContent);
            }

            contentEl.innerHTML = processedContent;
            editedEl.classList.add('edited');

            if (typeof twemoji !== 'undefined') {
                twemoji.parse(contentEl, {
                    folder: 'svg',
                    ext: '.svg',
                    className: 'emoji'
                });
            }

            contentEl.querySelectorAll('img.uploaded-image').forEach(img => {
                img.addEventListener('click', (e) => {
                    e.preventDefault();
                    if (typeof Uploads !== 'undefined' && Uploads.openImageModal) {
                        Uploads.openImageModal(img.src);
                    }
                });

                img.addEventListener('load', () => {
                    Messages.scrollToBottom();
                });
            });
        }
        AppState.setEditingMessage(null);
    },

    handleDelete: (msg) => {
        const deletedEl = document.querySelector(`[data-message-id="${msg.messageId}"]`);
        if (deletedEl) {
            deletedEl.remove();
        }
    },

    addSystem: (text) => {
        const messageEl = Utils.el('div', 'message system');
        messageEl.innerHTML = text;
        DOM.messagesArea().appendChild(messageEl);
        Messages.scrollToBottom();
    },

    addError: (text) => {
        const messageEl = Utils.el('div', 'message error');
        messageEl.innerHTML = text;
        DOM.messagesArea().appendChild(messageEl);
        Messages.scrollToBottom();
    },

    scrollToBottomExpectingImage: (messageEl) => {

        Messages.scrollToBottom();

        const images = messageEl.querySelectorAll('img');
        if (images.length === 0) {
            return;
        }

        let loadedCount = 0;
        const totalImages = images.length;

        const checkAllLoaded = () => {
            loadedCount++;
            if (loadedCount === totalImages) {
                Messages.scrollToBottom();
            }
        };

        images.forEach(img => {
            if (img.complete && img.naturalHeight !== 0) {
                checkAllLoaded();
            } else {
                img.addEventListener('load', checkAllLoaded, { once: true });
                img.addEventListener('error', checkAllLoaded, { once: true });
            }
        });
        setTimeout(() => {
            Messages.scrollToBottom();
        }, 100);
    },

    scrollToBottom: () => {
        const messagesArea = DOM.messagesArea();
        const threshold = 200;

        const isNearBottom = messagesArea.scrollHeight - messagesArea.scrollTop - messagesArea.clientHeight <= threshold;

        if (isNearBottom) {
            messagesArea.scrollTop = messagesArea.scrollHeight;
        }
    }

};