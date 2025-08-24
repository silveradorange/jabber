window.Emojis = {
    init: () => {
        Emojis.bindEvents();
        Emojis.setupPicker();
    },

    bindEvents: () => {
        DOM.emojiBtn().addEventListener('click', Emojis.togglePicker);
        document.addEventListener('click', Emojis.handleOutsideClick);
    },

    togglePicker: () => {
        DOM.emojiPicker().classList.toggle('active');
    },

    handleOutsideClick: (e) => {
        const emojiBtn = DOM.emojiBtn();
        const emojiPicker = DOM.emojiPicker();

        if (!emojiBtn.contains(e.target) && !emojiPicker.contains(e.target)) {
            emojiPicker.classList.remove('active');
        }
    },

    setupPicker: () => {
        const emojiGrid = DOM.emojiGrid();
        emojiGrid.innerHTML = '';

        ChatConfig.STANDARD_EMOJIS.forEach(emoji => {
            const btn = Utils.el('button', 'emoji-btn');
            btn.innerHTML = emoji;
            btn.onclick = () => Emojis.insert(emoji);

            if (typeof twemoji !== 'undefined') {
                twemoji.parse(btn, {
                    folder: 'svg',
                    ext: '.svg',
                    className: 'emoji'
                });
            }

            emojiGrid.appendChild(btn);
        });

        Object.entries(AppState.customEmojis).forEach(([name, emoji]) => {
            const btn = Utils.el('button', 'emoji-btn');
            const img = Utils.el('img');
            img.src = `/emojis/${emoji.filename}`;
            img.alt = `:${name}:`;
            img.className = 'emoji';
            btn.appendChild(img);
            btn.onclick = () => Emojis.insert(`:${name}:`);
            emojiGrid.appendChild(btn);
        });
    },

    insert: (emoji) => {
        const messageInput = DOM.messageInput();
        const start = messageInput.selectionStart;
        const end = messageInput.selectionEnd;
        const text = messageInput.value;

        messageInput.value = text.substring(0, start) + emoji + text.substring(end);
        messageInput.focus();
        messageInput.setSelectionRange(start + emoji.length, start + emoji.length);

        DOM.emojiPicker().classList.remove('active');

        messageInput.dispatchEvent(new Event('input'));
    },

    upload: async (file, name) => {
    const formData = new FormData();
    formData.append('emoji', file);
    formData.append('emojiName', name);
    formData.append('username', AppState.userData?.username);
    formData.append('password', AppState.userData?.password);

    try {
        const response = await fetch('/api/admin/upload-emoji', {
            method: 'POST',
            body: formData
        });

        const result = await response.json();

        if (result.success) {
            Utils.toast(`emoji :${result.emojiId}: uploaded!`, 'success');
            AppState.customEmojis[result.emojiId] = {
                name: result.emojiId,
                filename: result.filename
            };
            Emojis.setupPicker();
            return true;
        } else {
            Utils.toast('emoji upload failed: ' + (result.error || 'unknown error'), 'error');
            return false;
        }
    } catch (err) {
        Utils.toast('emoji upload failed', 'error');
        console.error('Emoji upload error:', err);
        return false;
    }
},
};
export const Emojis = window.Emojis;