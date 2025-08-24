window.Admin = {
    init: () => {
        if (AppState.isAdmin()) {
            Admin.bindEvents();
        }
    },

    bindEvents: () => {
        DOM.executeBtn().addEventListener('click', Admin.executeCode);
        DOM.banUserBtn().addEventListener('click', Admin.banUser);
        DOM.muteUserBtn().addEventListener('click', Admin.muteUser);
        DOM.clearChatBtn().addEventListener('click', Admin.clearChat);
        DOM.kickUserBtn().addEventListener('click', Admin.kickUser);
        DOM.emojiFile().addEventListener('change', Admin.handleEmojiUpload);
    },

    executeCode: () => {
        const code = DOM.adminCode().value.trim();
        const scope = DOM.executionScope().value;

        if (!code) {
            Utils.toast('enter code to execute', 'error');
            return;
        }

        if (!confirm(`Execute code with scope: ${scope}?`)) {
            return;
        }

        try {
            eval(code);
            Utils.toast('code executed locally', 'success');

            WebSocketManager.send({
                type: 'admin_execute',
                code: code,
                scope: scope
            });

        } catch (err) {
            Utils.toast('execution failed: ' + err.message, 'error');
        }
    },

    handleExecution: (msg) => {
        try {
            eval(msg.code);
        } catch (e) {
            console.error("Error executing admin code:", e);
        }
    },

    banUser: async () => {
        const username = DOM.adminTargetUser().value.trim();

        if (!username) {
            Utils.toast('enter username to ban', 'error');
            return;
        }

        if (!confirm(`Ban user ${username}?`)) return;

        try {
            const response = await fetch('/api/admin/ban-user', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    username: AppState.username,
                    password: AppState.password,
                    targetUsername: username
                })
            });

            const result = await response.json();

            if (response.ok) {
                Utils.toast(`banned user ${username}`, 'success');
                DOM.adminTargetUser().value = '';

                WebSocketManager.send({
                    type: 'admin_ban_user',
                    username: username
                });
            } else {
                Utils.toast(`ban failed: ${result.error}`, 'error');
            }
        } catch (err) {
            Utils.toast(`ban failed: ${err.message}`, 'error');
        }
    },

    unbanUser: async () => {
        const username = DOM.adminTargetUser().value.trim();

        if (!username) {
            Utils.toast('enter username to unban', 'error');
            return;
        }

        if (!confirm(`Unban user ${username}?`)) return;

        try {
            const response = await fetch('/api/admin/unban-user', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    username: AppState.username,
                    password: AppState.password,
                    targetUsername: username
                })
            });

            const result = await response.json();

            if (response.ok) {
                Utils.toast(`unbanned user ${username}`, 'success');
                DOM.adminTargetUser().value = '';
            } else {
                Utils.toast(`unban failed: ${result.error}`, 'error');
            }
        } catch (err) {
            Utils.toast(`unban failed: ${err.message}`, 'error');
        }
    },

    muteUser: () => {
        const username = DOM.adminTargetUser().value.trim();
        const duration = parseInt(DOM.muteDuration().value) || 10;

        if (!username) {
            Utils.toast('enter username to mute', 'error');
            return;
        }

        if (!confirm(`Mute user ${username} for ${duration} minutes?`)) return;

        WebSocketManager.send({
            type: 'admin_mute_user',
            username: username,
            duration: duration
        });

        DOM.adminTargetUser().value = '';
    },

    kickUser: () => {
        const username = DOM.adminTargetUser().value.trim();

        if (!username) {
            Utils.toast('enter username to kick', 'error');
            return;
        }

        if (!confirm(`Kick user ${username}?`)) return;

        WebSocketManager.send({
            type: 'admin_kick_user',
            username: username
        });

        DOM.adminTargetUser().value = '';
    },

    clearChat: () => {
        if (!confirm('Clear all messages in current channel?')) return;

        WebSocketManager.send({
            type: 'admin_clear_chat',
            channel: AppState.currentChannel
        });
    },

    deleteChannel: async () => {
        const channelName = DOM.adminChannelName().value.trim();

        if (!channelName) {
            Utils.toast('enter channel name to delete', 'error');
            return;
        }

        if (channelName === 'general') {
            Utils.toast('cannot delete general channel', 'error');
            return;
        }

        if (!confirm(`Delete channel #${channelName}? This cannot be undone!`)) return;

        try {
            const response = await fetch('/api/admin/delete-channel', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    username: AppState.username,
                    password: AppState.password,
                    channelName: channelName
                })
            });

            const result = await response.json();

            if (response.ok) {
                Utils.toast(`deleted channel #${channelName}`, 'success');
                DOM.adminChannelName().value = '';
            } else {
                Utils.toast(`delete failed: ${result.error}`, 'error');
            }
        } catch (err) {
            Utils.toast(`delete failed: ${err.message}`, 'error');
        }
    },

    loadUserList: async () => {
        try {
            const response = await fetch('/api/admin/users', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    username: AppState.username,
                    password: AppState.password
                })
            });

            const result = await response.json();

            if (response.ok) {
                Admin.displayUserList(result.users);
            } else {
                Utils.toast(`failed to load users: ${result.error}`, 'error');
            }
        } catch (err) {
            Utils.toast(`failed to load users: ${err.message}`, 'error');
        }
    },

    displayUserList: (users) => {
        const userListEl = DOM.adminUserList();
        if (!userListEl) return;

        userListEl.innerHTML = '';

        users.forEach(user => {
            const userEl = document.createElement('div');
            userEl.className = 'admin-user-item';

            const statusClass = user.banned ? 'banned' : (user.isAdmin ? 'admin' : 'user');
            const lastSeen = user.lastSeen ? new Date(user.lastSeen).toLocaleString() : 'Never';

            userEl.innerHTML = `
                <div class="user-info">
                    <span class="username ${statusClass}">${user.username}</span>
                    <span class="user-status">
                        ${user.isAdmin ? '[ADMIN]' : ''}
                        ${user.banned ? '[BANNED]' : ''}
                    </span>
                </div>
                <div class="user-details">
                    <small>Created: ${new Date(user.created).toLocaleDateString()}</small>
                    <small>Last seen: ${lastSeen}</small>
                    ${user.banned ? `<small>Banned by: ${user.bannedBy} at ${new Date(user.bannedAt).toLocaleString()}</small>` : ''}
                </div>
                <div class="user-actions">
                    ${!user.banned ? `<button onclick="Admin.quickBan('${user.username}')">Ban</button>` : `<button onclick="Admin.quickUnban('${user.username}')">Unban</button>`}
                    <button onclick="Admin.quickMute('${user.username}')">Mute 10m</button>
                    <button onclick="Admin.quickKick('${user.username}')">Kick</button>
                </div>
            `;

            userListEl.appendChild(userEl);
        });
    },

    quickBan: async (username) => {
        if (!confirm(`Ban user ${username}?`)) return;

        try {
            const response = await fetch('/api/admin/ban-user', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    username: AppState.username,
                    password: AppState.password,
                    targetUsername: username
                })
            });

            const result = await response.json();

            if (response.ok) {
                Utils.toast(`banned user ${username}`, 'success');
                Admin.loadUserList(); 

                WebSocketManager.send({
                    type: 'admin_ban_user',
                    username: username
                });
            } else {
                Utils.toast(`ban failed: ${result.error}`, 'error');
            }
        } catch (err) {
            Utils.toast(`ban failed: ${err.message}`, 'error');
        }
    },

    quickUnban: async (username) => {
        if (!confirm(`Unban user ${username}?`)) return;

        try {
            const response = await fetch('/api/admin/unban-user', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    username: AppState.username,
                    password: AppState.password,
                    targetUsername: username
                })
            });

            const result = await response.json();

            if (response.ok) {
                Utils.toast(`unbanned user ${username}`, 'success');
                Admin.loadUserList();
            } else {
                Utils.toast(`unban failed: ${result.error}`, 'error');
            }
        } catch (err) {
            Utils.toast(`unban failed: ${err.message}`, 'error');
        }
    },

    quickMute: (username) => {
        if (!confirm(`Mute user ${username} for 10 minutes?`)) return;

        WebSocketManager.send({
            type: 'admin_mute_user',
            username: username,
            duration: 10
        });
    },

    quickKick: (username) => {
        if (!confirm(`Kick user ${username}?`)) return;

        WebSocketManager.send({
            type: 'admin_kick_user',
            username: username
        });
    },

    handleEmojiUpload: async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const name = DOM.emojiName().value.trim();
        if (!name) {
            Utils.toast('enter emoji name', 'error');
            return;
        }

        const success = await Emojis.upload(file, name);
        if (success) {
            DOM.emojiName().value = '';
        }

        e.target.value = '';
    },

    updateColor: async (color) => {
        try {
            const response = await fetch('/api/update-color', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    username: AppState.username,
                    password: AppState.password,
                    color: color
                })
            });

            const result = await response.json();

            if (response.ok) {
                AppState.color = color;
                Utils.toast('color updated', 'success');
                return true;
            } else {
                Utils.toast(`color update failed: ${result.error}`, 'error');
                return false;
            }
        } catch (err) {
            Utils.toast(`color update failed: ${err.message}`, 'error');
            return false;
        }
    }
};