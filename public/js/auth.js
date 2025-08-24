window.Auth = {
    isSignupMode: false,

    init: () => {
        Auth.bindEvents();
        Auth.checkStoredAuth();
    },

    bindEvents: () => {
        DOM.authToggle().addEventListener('click', Auth.toggleMode);
        DOM.authSubmit().addEventListener('click', Auth.handleSubmit);
    },

    toggleMode: () => {
        Auth.isSignupMode = !Auth.isSignupMode;
        Auth.updateUI();
    },

    updateUI: () => {
        const title = Auth.isSignupMode ? 'create account' : 'login to chat';
        const submitText = Auth.isSignupMode ? 'sign up' : 'login';
        const toggleText = Auth.isSignupMode
            ? 'have an account? click here to login'
            : 'need an account? click here to sign up';

        DOM.authTitle().textContent = title;
        DOM.authSubmit().textContent = submitText;
        DOM.authToggle().textContent = toggleText;
        DOM.adminKeyInput().style.display = Auth.isSignupMode ? 'block' : 'none';
    },

    handleSubmit: async () => {
        const username = DOM.authUsername().value.trim();
        const password = DOM.authPassword().value.trim();

        if (!username || !password) {
            Utils.toast('please enter username and password', 'error');
            return;
        }

        try {
            const endpoint = Auth.isSignupMode ? '/api/signup' : '/api/login';
            const body = { username, password };

            if (Auth.isSignupMode && DOM.adminKeyInput().value.trim()) {
                body.adminKey = DOM.adminKeyInput().value.trim();
            }

            const response = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });

            const result = await response.json();

            if (result.success) {
                window.location.reload();
                Auth.handleSuccess(result.userData);
            } else {
                Utils.toast(result.error, 'error');
            }
        } catch (err) {
            Utils.toast('connection error', 'error');
        }
    },

    handleSuccess: (userData) => {
        AppState.setUserData(userData);
        DOM.authModal().classList.remove('active');

        if (Auth.isSignupMode) {
            Utils.toast('account created & logged in!', 'success');
            DOM.authPassword().value = '';
            DOM.adminKeyInput().value = '';
        }

        Auth.updateUserInfo();
        UI.initializeChat();
    },

    checkStoredAuth: () => {
        const stored = Utils.getStoredAuth();
        if (stored.username) {
            AppState.setUserData(stored);
            Auth.updateUserInfo();
            UI.initializeChat();
        } else {
            DOM.authModal().classList.add('active');
        }
    },

    updateUserInfo: () => {
        const userData = AppState.userData;
        if (!userData) return;

        DOM.userInfo().style.display = 'block';
        DOM.usernameDisplay().textContent = userData.username;
        DOM.colorPicker().value = userData.color || '#ffffff';

        if (userData.isAdmin) {
            DOM.adminBadge().style.display = 'inline';
            DOM.adminPanel().style.display = 'block';
        }
    },

    logout: () => {
        localStorage.removeItem('chat.auth');
        AppState.reset();
        DOM.userInfo().style.display = 'none';
        DOM.adminBadge().style.display = 'none';
        DOM.adminPanel().style.display = 'none';
        DOM.authModal().classList.add('active');

        if (AppState.ws) {
            AppState.ws.close();
        }
    }
};
export const Auth = window.Auth;