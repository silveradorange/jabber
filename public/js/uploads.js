window.Uploads = {
    init: () => {
        Uploads.bindEvents();
    },

    bindEvents: () => {
        DOM.imageBtn().addEventListener('click', Uploads.triggerImageUpload);
        DOM.imageFile().addEventListener('change', Uploads.handleImageUpload);

        const messageArea = DOM.messagesArea();
        messageArea.addEventListener('dragover', Uploads.handleDragOver);
        messageArea.addEventListener('drop', Uploads.handleDrop);
    },

    triggerImageUpload: () => {
        DOM.imageFile().click();
    },

    handleImageUpload: async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        await Uploads.processImageFile(file);

        e.target.value = '';
    },

    handleDragOver: (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'copy';
    },

    handleDrop: async (e) => {
        e.preventDefault();
        e.stopPropagation();

        const files = Array.from(e.dataTransfer.files);
        const imageFiles = files.filter(file => file.type.startsWith('image/'));

        if (imageFiles.length === 0) {
            Utils.toast('no image files found', 'error');
            return;
        }

        await Uploads.processImageFile(imageFiles[0]);
    },

    processImageFile: async (file) => {

        if (!file.type.startsWith('image/')) {
            Utils.toast('please select an image file', 'error');
            return;
        }

        if (file.size > ChatConfig.MAX_IMAGE_SIZE) {
            Utils.toast('image too large (max 5MB)', 'error');
            return;
        }

        const success = await Uploads.uploadImage(file);
        return success;
    },

    uploadImage: async (file) => {
        const formData = new FormData();
        formData.append('image', file);

        try {
            Utils.toast('uploading image...', 'info');

            const response = await fetch('/api/upload-image', {
                method: 'POST',
                body: formData
            });

            const result = await response.json();

            if (result.success && result.url) {

                WebSocketManager.send({
                    type: 'user',
                    content: `[IMAGE:${result.url}]`,
                    messageType: 'image',
                    imageUrl: result.url,
                    fileName: result.filename
                });

                Utils.toast('image uploaded!', 'success');
                return true;
            } else {
                Utils.toast('upload failed: ' + (result.error || 'unknown error'), 'error');
                return false;
            }
        } catch (err) {
            Utils.toast('upload failed', 'error');
            console.error('Upload error:', err);
            return false;
        }
    },

    previewImage: (file, callback) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            callback(e.target.result);
        };
        reader.readAsDataURL(file);
    },

    createPreview: (imageSrc) => {
        const preview = Utils.el('img', 'image-preview');
        preview.src = imageSrc;
        preview.style.maxWidth = '200px';
        preview.style.maxHeight = '200px';
        preview.style.objectFit = 'contain';
        return preview;
    },

    processImageContent: (content) => {

        return content.replace(/\[IMAGE:([^\]]+)\]/g, (match, url) => {
            return `<div class="uploaded-image-container">
                <img class="uploaded-image" 
                     src="${url}" 
                     alt="uploaded image" 
                     loading="lazy"
                     onclick="Uploads.openImageModal('${url}')"
                     style="max-width: 100%; max-height: 300px; cursor: pointer; border-radius: 4px;">
            </div>`;
        });
    },

    openImageModal: (imageUrl) => {
        const modal = Utils.el('div', 'image-modal');
        modal.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0,0,0,0.8);
            display: flex;
            justify-content: center;
            align-items: center;
            z-index: 1000;
            cursor: pointer;
        `;

        const img = Utils.el('img');
        img.src = imageUrl;
        img.style.cssText = `
            max-width: 90%;
            max-height: 90%;
            object-fit: contain;
        `;

        modal.appendChild(img);
        document.body.appendChild(modal);

        modal.addEventListener('click', () => {
            document.body.removeChild(modal);
        });

        const closeOnEscape = (e) => {
            if (e.key === 'Escape') {
                document.body.removeChild(modal);
                document.removeEventListener('keydown', closeOnEscape);
            }
        };
        document.addEventListener('keydown', closeOnEscape);
    }
};