import { setSoundEnabled } from './sound.js';
import { Utils } from './utils.js';
import { Auth } from './auth.js';

window.Settings = {
    init: () => {
        Settings.bindEventListeners();
        Settings.loadSettings();
    },

    bindEventListeners: () => {

        document.getElementById('settings_btn').onclick = () => {
            Settings.showModal();
        };

        document.getElementById('logout_btn').onclick = () => {
            if (!confirm('Are you sure you want to log out?')) return;
            Auth.logout();
            window.location.reload();
        };

        document.getElementById('settings_close').onclick = () => {
            Settings.hideModal();
        };

        document.getElementById('sound_toggle').onchange = (e) => {
            setSoundEnabled(e.target.checked);
            Settings.saveSetting('soundEnabled', e.target.checked);
        };

        document.querySelectorAll('[name="display_type"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                Settings.handleDisplayTypeChange(e.target.value);
                Settings.saveSetting('displayType', e.target.value);
            });
        });

        document.getElementById('update_display_name').onclick = Settings.updateDisplayName;

        document.getElementById('update_display_image').onclick = Settings.updateDisplayImage;

        document.getElementById('display_image').onchange = Settings.previewImage;

        document.getElementById('settings_modal').onclick = (e) => {
            if (e.target.id === 'settings_modal') {
                Settings.hideModal();
            }
        };
    },

    showModal: () => {
        const modal = document.getElementById('settings_modal');
        if (modal) {
            modal.style.display = 'block';
            Settings.loadCurrentSettings();
        }
    },

    hideModal: () => {
        const modal = document.getElementById('settings_modal');
        if (modal) {
            modal.style.display = 'none';
        }
    },

    handleDisplayTypeChange: (displayType) => {
        document.getElementById('text_display_settings').style.display = 
            displayType === 'text' ? 'block' : 'none';
        document.getElementById('image_display_settings').style.display = 
            displayType === 'image' ? 'block' : 'none';
    },

    updateDisplayName: async () => {
        const displayNameInput = document.getElementById('display_name');
        const newDisplayName = displayNameInput.value.trim();

        if (!newDisplayName) {
            Utils.toast('Display name cannot be empty', 'error');
            return;
        }

        if (newDisplayName.length > 32) {
            Utils.toast('Display name too long (max 32 characters)', 'error');
            return;
        }

        if (!window.AppState?.userData?.username) {
            Utils.toast('User not logged in', 'error');
            return;
        }

        const button = document.getElementById('update_display_name');
        const originalText = button.textContent;
        button.disabled = true;
        button.textContent = 'Updating...';

        try {
            const response = await fetch('/api/update-display-text', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    username: window.AppState.userData.username,
                    displayText: newDisplayName,
                    username: AppState.userData?.username,
                    password: AppState.userData?.password,
                })
            });

            if (response.ok) {
                const data = await response.json();

                window.AppState.userData.displayName = {
                    type: 'text',
                    text: newDisplayName
                };

                Utils.toast('Display name updated!');
                Settings.saveSetting('displayName', newDisplayName);
            } else {
                const error = await response.json();
                Utils.toast(error.error || 'Failed to update display name', 'error');
            }
        } catch (err) {
            console.error('Update error:', err);
            Utils.toast('Failed to update display name', 'error');
        } finally {
            Settings.resetButton(button, originalText);
        }
    },

    updateDisplayImage: async () => {
        const fileInput = document.getElementById('display_image');
        if (!fileInput.files[0]) {
            Utils.toast('Please select an image first', 'error');
            return;
        }

        const file = fileInput.files[0];
        if (!/^image\/(png|gif|jpeg)$/i.test(file.type)) {
            Utils.toast('Only PNG, GIF, and JPEG images are allowed', 'error');
            return;
        }

        const maxSize = 5 * 1024 * 1024; 
        if (file.size > maxSize) {
            Utils.toast('Image must be smaller than 5MB', 'error');
            return;
        }

        const button = document.getElementById('update_display_image');
        const originalText = button.textContent;
        button.disabled = true;
        button.textContent = 'Uploading...';

        const formData = new FormData();
        formData.append('image', file);

        if (!window.AppState?.userData?.username) {
            Utils.toast('User not logged in', 'error');
            Settings.resetButton(button, originalText);
            return;
        }
        formData.append('username', window.AppState.userData.username);
        formData.append('password', window.AppState.userData.password);

        try {
            const response = await fetch('/api/update-display-image', {
                method: 'POST',
                body: formData
            });

            if (response.ok) {
                const data = await response.json();
                window.AppState.userData.displayName = {
                    type: 'image',
                    url: data.url
                };
                Utils.toast('Display image updated!');

                const preview = document.getElementById('display_image_preview');
                if (preview) {
                    preview.src = data.url;
                    preview.style.display = 'block';
                }

                Settings.saveSetting('displayImage', data.url);
            } else {
                const error = await response.json();
                Utils.toast(error.error, 'error');
            }
        } catch (err) {
            console.error('Upload error:', err);
            Utils.toast('Failed to update display image', 'error');
        } finally {
            Settings.resetButton(button, originalText);
        }
    },

    previewImage: (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const preview = document.getElementById('display_image_preview');
        if (!preview) return;

        if (!/^image\/(png|gif|jpeg)$/i.test(file.type)) {
            Utils.toast('Only PNG, GIF, and JPEG images are allowed', 'error');
            e.target.value = ''; 
            preview.style.display = 'none';
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            preview.src = e.target.result;
            preview.style.display = 'block';
        };
        reader.readAsDataURL(file);
    },

    resetButton: (button, originalText) => {
        button.disabled = false;
        button.textContent = originalText;
    },

    saveSetting: (key, value) => {
        try {
            const settings = Settings.getStoredSettings();
            settings[key] = value;
            localStorage.setItem('chat.settings', JSON.stringify(settings));
        } catch (err) {
            console.warn('Failed to save setting:', err);
        }
    },

    getSetting: (key, defaultValue = null) => {
        try {
            const settings = Settings.getStoredSettings();
            return settings.hasOwnProperty(key) ? settings[key] : defaultValue;
        } catch (err) {
            console.warn('Failed to get setting:', err);
            return defaultValue;
        }
    },

    getStoredSettings: () => {
        try {
            return JSON.parse(localStorage.getItem('chat.settings') || '{}');
        } catch (err) {
            return {};
        }
    },

    loadSettings: () => {

        const soundEnabled = Settings.getSetting('soundEnabled', true);
        const soundToggle = document.getElementById('sound_toggle');
        if (soundToggle) {
            soundToggle.checked = soundEnabled;
            setSoundEnabled(soundEnabled);
        }

        const displayType = Settings.getSetting('displayType', 'text');
        const displayRadio = document.querySelector(`[name="display_type"][value="${displayType}"]`);
        if (displayRadio) {
            displayRadio.checked = true;
            Settings.handleDisplayTypeChange(displayType);
        }
    },

    loadCurrentSettings: () => {

        if (window.AppState?.userData) {
            const userData = window.AppState.userData;

            if (userData.displayName) {
                const displayType = userData.displayName.type || 'text';
                const displayRadio = document.querySelector(`[name="display_type"][value="${displayType}"]`);
                if (displayRadio) {
                    displayRadio.checked = true;
                    Settings.handleDisplayTypeChange(displayType);
                }

                if (displayType === 'text' && userData.displayName.text) {
                    const displayNameInput = document.getElementById('display_name');
                    if (displayNameInput) {
                        displayNameInput.value = userData.displayName.text;
                    }
                }

                if (displayType === 'image' && userData.displayName.url) {
                    const preview = document.getElementById('display_image_preview');
                    if (preview) {
                        preview.src = userData.displayName.url;
                        preview.style.display = 'block';
                    }
                }
            }
        }
    },

    setTheme: (theme) => {
        document.body.className = theme;
        Settings.saveSetting('theme', theme);
    },

    getTheme: () => {
        return Settings.getSetting('theme', 'dark');
    },

    resetSettings: () => {
        if (confirm('Are you sure you want to reset all settings to default?')) {
            localStorage.removeItem('chat.settings');
            Settings.loadSettings();
            Utils.toast('Settings reset to default');
        }
    }
};