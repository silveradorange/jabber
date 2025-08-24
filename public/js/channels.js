window.Channels = {
    init: () => {
        Channels.bindEvents();
        Channels.load();
    },

    bindEvents: () => {
        DOM.createChannelBtn().addEventListener('click', Channels.create);
        DOM.joinChannelBtn().addEventListener('click', Channels.join);
    },

    create: () => {
    const name = DOM.newChannelName().value.trim();
    const isPublic = DOM.getChannelTypeValue() === 'public';

    if (!Utils.isValidChannelName(name)) {
        Utils.toast('enter valid channel name (max 20 chars)', 'error');
        return;
    }

    WebSocketManager.send({
        type: 'create_channel',
        channel: name,
        isPublic: isPublic,
        username: AppState.userData?.username,
        password: AppState.userData?.password
    });

    DOM.newChannelName().value = '';
},

join: () => {
    const name = DOM.newChannelName().value.trim();

    if (!Utils.isValidChannelName(name)) {
        Utils.toast('enter valid channel name', 'error');
        return;
    }

    if (name === AppState.currentChannel) {
        Utils.toast('already in that channel', 'error');
        return;
    }

    WebSocketManager.send({
        type: 'join_channel',
        channel: name,
        username: AppState.userData?.username,
        password: AppState.userData?.password
    });

    DOM.newChannelName().value = '';
},

    switch: (channelName) => {
        if (AppState.currentChannel !== channelName) {
            WebSocketManager.send({ type: 'join_channel', channel: channelName });
        }
    },

    load: async () => {
        try {
            const response = await fetch(`/api/channels?username=${AppState.userData.username}`);
            const channelData = await response.json();

            AppState.setChannels(channelData);
            Channels.render(channelData);
        } catch (err) {
            Utils.toast('failed to load channels', 'error');
        }
    },

    render: (channelData) => {
        const channelList = DOM.channelList();
        channelList.innerHTML = '';

        channelData.forEach(channel => {
            const channelEl = Utils.el('div', 'channel-item');
            channelEl.dataset.channelName = channel.name;

            const nameEl = Utils.el('div', 'channel-name');
            nameEl.textContent = `#${channel.name}`;

            const metaEl = Utils.el('div', 'channel-meta');
            metaEl.textContent = channel.isPublic ? 'public' : 'private';

            channelEl.appendChild(nameEl);
            channelEl.appendChild(metaEl);

            if (channel.name === AppState.currentChannel) {
                channelEl.classList.add('active');
            }

            channelEl.onclick = () => Channels.switch(channel.name);
            channelList.appendChild(channelEl);
        });
    },

    highlightCurrent: () => {
        const allChannels = document.querySelectorAll('.channel-item');
        allChannels.forEach(ch => {
            const channelName = ch.dataset.channelName;
            if (channelName === AppState.currentChannel) {
                ch.classList.add('active');
            } else {
                ch.classList.remove('active');
            }
        });
    }
};