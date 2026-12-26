/* =========================================================
   DA3MI R — AI ASSISTANT SYSTEM
   الإصدار 5.1
   شاشة محادثة كاملة + دعم الصور (إصلاح: سجل نصي فقط)
   ربط Supabase Edge Function (da3mi-ai)
   الألوان عبر متغيرات التصميم فقط — بدون تدرجات
   ========================================================= */

"use strict";

const Da3miAssistant = (() => {

    const STORAGE_KEY = "DA3MI_R_AI_CHATS_V1";
    const STYLE_ID = "da3mi-ai-styles";
    const FUNCTION_NAME = "da3mi-ai";
    const MAX_MESSAGE_LENGTH = 4000;
    const MAX_HISTORY = 20;
    const LAYER_ID = "da3mi-ai-layer";

    // إعدادات ضغط الصور
    const COMPRESS_MAX_DIM = 1024;
    const COMPRESS_QUALITY = 0.7;
    const MAX_IMAGES_PER_MESSAGE = 1;
    const IMAGE_PRIVACY_KEY = "DA3MI_R_AI_IMAGE_PRIVACY_ACK";

    const state = {
        chats: [],
        activeChatId: null,
        initialized: false,
        mountedRoot: null,
        busy: false,
        pendingImages: [], // base64 strings جاهزة للإرسال
        privacyAcknowledged: false
    };

    let elements = {
        root: null,
        chatList: null,
        messages: null,
        input: null,
        send: null,
        status: null,
        counter: null,
        drawer: null,
        scrim: null,
        fileInput: null,
        attachBtn: null,
        previewArea: null,
        lightbox: null
    };

    /* =====================================================
       1. الأدوات العامة
    ===================================================== */

    function createId() {
        return Date.now().toString(36) +
            Math.random().toString(36).slice(2, 10);
    }

    function createElement(tag, className, text) {
        const node = document.createElement(tag);

        if (className) node.className = className;

        if (text !== undefined && text !== null) {
            node.textContent = String(text);
        }

        return node;
    }

    function createIcon(className) {
        const node = document.createElement("i");
        node.className = className;
        node.setAttribute("aria-hidden", "true");
        return node;
    }

    function formatTime(value) {
        try {
            const date = new Date(value);

            if (Number.isNaN(date.getTime())) return "";

            return new Intl.DateTimeFormat("ar", {
                hour: "2-digit",
                minute: "2-digit"
            }).format(date);

        } catch {
            return "";
        }
    }

    function getActiveChat() {
        return state.chats.find(
            chat => chat.id === state.activeChatId
        ) || null;
    }

    function setStatus(message, type = "info") {
        if (!elements.status) return;

        const label = elements.status.querySelector(
            ".da-ai-status-text"
        );

        if (label) {
            label.textContent = message;
        }

        elements.status.dataset.type = type;
    }

    function getAuthClient() {
        const auth = window.DA3MI_AUTH;

        if (!auth || !auth.client) {
            throw new Error(
                "خدمة تسجيل الدخول لم تكتمل. أعيدي تحميل التطبيق."
            );
        }

        return auth.client;
    }

    /* =====================================================
       2. التخزين المحلي
    ===================================================== */

    function loadChats() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);

            if (!saved) return [];

            const parsed = JSON.parse(saved);

            if (!Array.isArray(parsed)) return [];

            return parsed
                .filter(chat =>
                    chat &&
                    typeof chat.id === "string" &&
                    Array.isArray(chat.messages)
                )
                .map(chat => ({
                    id: chat.id,
                    title: String(chat.title || "محادثة جديدة"),
                    createdAt: chat.createdAt ||
                        new Date().toISOString(),
                    updatedAt: chat.updatedAt ||
                        new Date().toISOString(),

                    messages: chat.messages
                        .filter(message =>
                            message &&
                            typeof message.text === "string"
                        )
                        .map(message => ({
                            id: String(message.id || createId()),

                            role: [
                                "user",
                                "assistant",
                                "system"
                            ].includes(message.role)
                                ? message.role
                                : "system",

                            text: message.text,

                            images: Array.isArray(message.images)
                                ? message.images.filter(img => typeof img === "string")
                                : [],

                            createdAt: message.createdAt ||
                                new Date().toISOString()
                        }))
                }));

        } catch (error) {
            console.error(
                "DA3MI AI: تعذر قراءة المحادثات",
                error
            );

            return [];
        }
    }

    function saveChats() {
        try {
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(state.chats)
            );

            return true;

        } catch (error) {
            console.error(
                "DA3MI AI: تعذر حفظ المحادثات",
                error
            );

            // إذا امتلأ التخزين، نحذف الصور من الرسائل القديمة
            if (error.name === "QuotaExceededError") {
                stripImagesFromOldChats();
                try {
                    localStorage.setItem(
                        STORAGE_KEY,
                        JSON.stringify(state.chats)
                    );
                    return true;
                } catch {
                    return false;
                }
            }

            return false;
        }
    }

    function stripImagesFromOldChats() {
        const totalMessages = state.chats.reduce(
            (sum, chat) => sum + chat.messages.length,
            0
        );
        const toStrip = Math.floor(totalMessages / 2);
        let stripped = 0;

        for (const chat of state.chats) {
            for (const msg of chat.messages) {
                if (stripped >= toStrip) return;
                if (msg.images && msg.images.length > 0) {
                    msg.images = [];
                    stripped++;
                }
            }
        }
    }

    /* =====================================================
       3. إدارة المحادثات
    ===================================================== */

    function createChat() {
        const now = new Date().toISOString();

        const chat = {
            id: createId(),
            title: "محادثة جديدة",
            createdAt: now,
            updatedAt: now,
            messages: []
        };

        state.chats.unshift(chat);
        state.activeChatId = chat.id;

        saveChats();

        return chat;
    }

    function selectChat(id) {
        if (state.busy) return false;

        const chat = state.chats.find(
            item => item.id === id
        );

        if (!chat) return false;

        state.activeChatId = id;
        render();

        return true;
    }

    function deleteChat(id) {
        if (state.busy) {
            setStatus(
                "انتظري حتى ينتهي إرسال الرسالة.",
                "error"
            );
            return false;
        }

        const chat = state.chats.find(
            item => item.id === id
        );

        if (!chat) return false;

        const accepted = window.confirm(
            "هل تريدين حذف هذه المحادثة نهائياً؟"
        );

        if (!accepted) return false;

        state.chats = state.chats.filter(
            item => item.id !== id
        );

        if (state.activeChatId === id) {
            state.activeChatId = state.chats.length
                ? state.chats[0].id
                : null;
        }

        if (!state.chats.length) {
            createChat();
        }

        const saved = saveChats();

        render();

        if (!saved) {
            setStatus(
                "تعذر حفظ التغييرات في التخزين المحلي.",
                "error"
            );
        }

        return true;
    }

    /* =====================================================
       4. ضغط الصور
    ===================================================== */

    function compressImage(file) {
        return new Promise((resolve, reject) => {
            if (!file.type.startsWith("image/")) {
                reject(new Error("الملف ليس صورة."));
                return;
            }

            const reader = new FileReader();

            reader.onload = (e) => {
                const img = new Image();

                img.onload = () => {
                    let { width, height } = img;

                    if (width > COMPRESS_MAX_DIM || height > COMPRESS_MAX_DIM) {
                        if (width > height) {
                            height = Math.round((height * COMPRESS_MAX_DIM) / width);
                            width = COMPRESS_MAX_DIM;
                        } else {
                            width = Math.round((width * COMPRESS_MAX_DIM) / height);
                            height = COMPRESS_MAX_DIM;
                        }
                    }

                    const canvas = document.createElement("canvas");
                    canvas.width = width;
                    canvas.height = height;

                    const ctx = canvas.getContext("2d");
                    ctx.drawImage(img, 0, 0, width, height);

                    const dataUrl = canvas.toDataURL("image/jpeg", COMPRESS_QUALITY);
                    resolve(dataUrl);
                };

                img.onerror = () => reject(new Error("تعذر قراءة الصورة."));
                img.src = e.target.result;
            };

            reader.onerror = () => reject(new Error("تعذر قراءة الملف."));
            reader.readAsDataURL(file);
        });
    }

    function handleImageSelect(event) {
        const file = event.target.files?.[0];
        if (!file) return;

        if (state.pendingImages.length >= MAX_IMAGES_PER_MESSAGE) {
            showToast("يمكنك إرفاق صورة واحدة فقط في كل رسالة.");
            event.target.value = "";
            return;
        }

        if (file.size > 10 * 1024 * 1024) {
            showToast("حجم الصورة كبير جداً. الحد الأقصى 10 ميغابايت.");
            event.target.value = "";
            return;
        }

        compressImage(file)
            .then(base64 => {
                state.pendingImages.push(base64);
                renderImagePreview();
                event.target.value = "";
            })
            .catch(error => {
                console.error("Image compression error:", error);
                showToast(error.message || "تعذر معالجة الصورة.");
                event.target.value = "";
            });
    }

    function renderImagePreview() {
        if (!elements.previewArea) return;

        elements.previewArea.replaceChildren();

        state.pendingImages.forEach((base64, index) => {
            const wrapper = createElement("div", "da-ai-preview-thumb");

            const img = document.createElement("img");
            img.src = base64;
            img.alt = "معاينة الصورة المرفقة";

            const removeBtn = createElement("button", "da-ai-preview-remove", "×");
            removeBtn.type = "button";
            removeBtn.setAttribute("aria-label", "إزالة الصورة");
            removeBtn.addEventListener("click", () => {
                state.pendingImages.splice(index, 1);
                renderImagePreview();
            });

            wrapper.append(img, removeBtn);
            elements.previewArea.appendChild(wrapper);
        });
    }

    function showToast(message) {
        if (typeof window.showToast === "function") {
            window.showToast(message, "error");
            return;
        }

        let toast = document.getElementById("da-ai-toast");
        if (!toast) {
            toast = createElement("div", "da-ai-toast");
            toast.id = "da-ai-toast";
            document.body.appendChild(toast);
        }

        toast.textContent = message;
        toast.classList.add("visible");

        clearTimeout(showToast.timer);
        showToast.timer = setTimeout(() => {
            toast.classList.remove("visible");
        }, 2500);
    }

    /* =====================================================
       5. تنبيه الخصوصية
    ===================================================== */

    function checkPrivacyAcknowledgment() {
        try {
            state.privacyAcknowledged =
                localStorage.getItem(IMAGE_PRIVACY_KEY) === "true";
        } catch {
            state.privacyAcknowledged = false;
        }
    }

    function showPrivacyModal(onConfirm) {
        const scrim = createElement("div", "da-ai-privacy-scrim");
        const modal = createElement("div", "da-ai-privacy-modal");

        modal.innerHTML = `
            <div class="da-ai-privacy-icon">
                <i class="fa-solid fa-shield-halved"></i>
            </div>
            <h3>تنبيه خصوصية الصور</h3>
            <p>
                الصور التي ترفقينها تُرسل إلى خدمة خارجية (Groq) لتحليلها،
                ولا تُخزَّن على خوادمنا.
                <br><br>
                <strong>لا ترفقي صوراً تحتوي على:</strong>
                <br>• معلومات شخصية حساسة (هوية، بطاقات، وثائق)
                <br>• صور طبية أو خاصة جداً
                <br>• صور لأشخاص دون موافقتهم
            </p>
            <div class="da-ai-privacy-actions">
                <button class="da-ai-privacy-cancel" type="button">إلغاء</button>
                <button class="da-ai-privacy-confirm" type="button">فهمت، تابعي</button>
            </div>
        `;

        scrim.appendChild(modal);
        document.body.appendChild(scrim);

        scrim.offsetHeight;
        scrim.classList.add("open");

        const cancelBtn = modal.querySelector(".da-ai-privacy-cancel");
        const confirmBtn = modal.querySelector(".da-ai-privacy-confirm");

        cancelBtn.addEventListener("click", () => {
            scrim.remove();
        });

        confirmBtn.addEventListener("click", () => {
            try {
                localStorage.setItem(IMAGE_PRIVACY_KEY, "true");
            } catch {}
            state.privacyAcknowledged = true;
            scrim.remove();
            if (onConfirm) onConfirm();
        });

        scrim.addEventListener("click", (e) => {
            if (e.target === scrim) scrim.remove();
        });
    }

    function triggerImagePicker() {
        showToast("ميزة تحليل الصور ستُفعَّل قريباً 🌿 المساعد الآن يرد على النصوص.");
    }

    /* =====================================================
       6. التصميم (متغيرات فقط)
    ===================================================== */

    function installStyles() {
        if (document.getElementById(STYLE_ID)) return;

        const style = document.createElement("style");
        style.id = STYLE_ID;

        style.textContent = `

        :root {
            --da-danger: #E5A09A;
        }

        .da-ai-layer {
            position: fixed;
            inset: 0;
            z-index: 4000;
            display: flex;
            flex-direction: column;
            background: var(--navy-900, #0B2B29);
            color: var(--text-primary, #F1F6F3);
            direction: rtl;
            font-family: inherit;
        }

        .da-ai-layer *,
        .da-ai-layer *::before,
        .da-ai-layer *::after {
            box-sizing: border-box;
        }

        .da-ai-topbar {
            display: flex;
            align-items: center;
            gap: 10px;
            padding:
                calc(10px + env(safe-area-inset-top))
                14px 10px;
            background: var(--navy-950, #071F1D);
            border-bottom: 1px solid var(--border, rgba(241,246,243,.09));
        }

        .da-ai-iconbtn {
            width: 40px;
            height: 40px;
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 13px;
            background: var(--navy-800, #123836);
            border: 1px solid var(--border, rgba(241,246,243,.09));
            color: var(--green-700, #8FE3CF);
            font-size: 15px;
            transition: transform .18s ease;
        }

        .da-ai-iconbtn:active {
            transform: scale(.92);
        }

        .da-ai-avatar {
            width: 42px;
            height: 42px;
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 14px;
            background: var(--gold-500, #E3C078);
            color: var(--navy-950, #071F1D);
            font-size: 17px;
        }

        .da-ai-topinfo {
            flex: 1;
            min-width: 0;
        }

        .da-ai-topinfo strong {
            display: block;
            color: var(--text-primary, #F1F6F3);
            font-size: 15px;
            font-weight: 800;
        }

        .da-ai-status {
            display: flex;
            align-items: center;
            gap: 6px;
            margin-top: 2px;
            color: var(--text-secondary, #A3BFB5);
            font-size: 11px;
        }

        .da-ai-status-dot {
            width: 7px;
            height: 7px;
            flex-shrink: 0;
            border-radius: 50%;
            background: var(--gold-500, #E3C078);
        }

        .da-ai-status[data-type="success"] .da-ai-status-dot {
            background: var(--green-700, #8FE3CF);
        }

        .da-ai-status[data-type="error"] .da-ai-status-dot {
            background: var(--da-danger, #E5A09A);
        }

        .da-ai-messages {
            flex: 1;
            overflow-y: auto;
            -webkit-overflow-scrolling: touch;
            display: flex;
            flex-direction: column;
            gap: 12px;
            padding: 16px 14px 10px;
            background: var(--navy-900, #0B2B29);
        }

        .da-ai-welcome {
            margin: auto;
            display: grid;
            gap: 10px;
            justify-items: center;
            padding: 20px;
            text-align: center;
            color: var(--text-secondary, #A3BFB5);
            line-height: 1.9;
        }

        .da-ai-welcome-icon {
            width: 70px;
            height: 70px;
            display: grid;
            place-items: center;
            border-radius: 24px;
            background: var(--navy-800, #123836);
            border: 1px solid var(--border, rgba(241,246,243,.09));
            color: var(--gold-400, #F0D69A);
            font-size: 27px;
        }

        .da-ai-welcome strong {
            color: var(--text-primary, #F1F6F3);
            font-size: 17px;
        }

        .da-ai-chips {
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
            justify-content: center;
            margin-top: 6px;
        }

        .da-ai-chip {
            padding: 9px 13px;
            border-radius: 999px;
            background: var(--navy-800, #123836);
            border: 1px solid var(--border, rgba(241,246,243,.09));
            color: var(--green-700, #8FE3CF);
            font-size: 12.5px;
            font-weight: 700;
            transition: transform .18s ease;
        }

        .da-ai-chip:active {
            transform: scale(.95);
        }

        .da-ai-message {
            max-width: 86%;
            padding: 13px 15px;
            border-radius: 18px;
            font-size: 16.5px;
            line-height: 1.9;
            overflow-wrap: anywhere;
            white-space: pre-wrap;
        }

        .da-ai-message.user {
            align-self: flex-end;
            background: var(--navy-700, #1B4744);
            color: var(--text-primary, #F1F6F3);
            border-bottom-left-radius: 6px;
        }

        .da-ai-message.assistant {
            align-self: flex-start;
            background: var(--green-100, #16403C);
            border: 1px solid var(--border, rgba(241,246,243,.09));
            color: var(--text-primary, #F1F6F3);
            border-bottom-right-radius: 6px;
        }

        .da-ai-message.system {
            align-self: stretch;
            padding: 11px 14px;
            border: 1px dashed var(--da-danger, #E5A09A);
            border-radius: 14px;
            background: transparent;
            color: var(--da-danger, #E5A09A);
            font-size: 13px;
            line-height: 1.8;
            text-align: center;
        }

        .da-ai-message time {
            display: block;
            margin-top: 7px;
            color: var(--text-light, #7FA096);
            font-size: 10.5px;
        }

        .da-ai-message-image {
            display: block;
            max-width: 100%;
            max-height: 220px;
            border-radius: 12px;
            margin-bottom: 8px;
            cursor: pointer;
            border: 1px solid var(--border, rgba(241,246,243,.09));
        }

        .da-ai-message-image:active {
            opacity: .85;
        }

        .da-ai-typing {
            align-self: flex-start;
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 12px 16px;
            border-radius: 18px;
            background: var(--green-100, #16403C);
            color: var(--green-700, #8FE3CF);
            font-size: 13px;
        }

        .da-ai-typing .dot {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: var(--green-700, #8FE3CF);
            animation: daAiPulse 1s infinite alternate;
        }

        .da-ai-typing .dot:nth-child(2) {
            animation-delay: .2s;
        }

        .da-ai-typing .dot:nth-child(3) {
            animation-delay: .4s;
        }

        @keyframes daAiPulse {
            from {
                opacity: .3;
                transform: translateY(0);
            }
            to {
                opacity: 1;
                transform: translateY(-4px);
            }
        }

        .da-ai-composer {
            display: grid;
            gap: 9px;
            padding:
                10px 12px
                calc(10px + env(safe-area-inset-bottom));
            background: var(--navy-950, #071F1D);
            border-top: 1px solid var(--border, rgba(241,246,243,.09));
        }

        .da-ai-preview-area {
            display: flex;
            gap: 8px;
            overflow-x: auto;
            padding: 4px 0;
        }

        .da-ai-preview-thumb {
            position: relative;
            flex-shrink: 0;
            width: 72px;
            height: 72px;
            border-radius: 12px;
            overflow: hidden;
            border: 1px solid var(--border, rgba(241,246,243,.09));
        }

        .da-ai-preview-thumb img {
            width: 100%;
            height: 100%;
            object-fit: cover;
        }

        .da-ai-preview-remove {
            position: absolute;
            top: 2px;
            left: 2px;
            width: 22px;
            height: 22px;
            border-radius: 50%;
            background: rgba(0,0,0,.7);
            color: #fff;
            border: 0;
            font-size: 14px;
            line-height: 1;
            cursor: pointer;
            display: grid;
            place-items: center;
        }

        .da-ai-input-row {
            display: flex;
            align-items: flex-end;
            gap: 8px;
        }

        .da-ai-input {
            flex: 1;
            min-width: 0;
            min-height: 48px;
            max-height: 140px;
            overflow-y: auto;
            padding: 12px 14px;
            border: 1px solid var(--border, rgba(241,246,243,.09));
            border-radius: 16px;
            background: var(--navy-800, #123836);
            color: var(--text-primary, #F1F6F3);
            font: inherit;
            font-size: 16px;
            line-height: 1.6;
            outline: none;
            resize: none;
            user-select: text;
            -webkit-user-select: text;
        }

        .da-ai-input:focus {
            border-color: var(--green-600, #2E9E83);
        }

        .da-ai-attach {
            width: 48px;
            height: 48px;
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 14px;
            background: var(--navy-800, #123836);
            border: 1px solid var(--border, rgba(241,246,243,.09));
            color: var(--green-700, #8FE3CF);
            font-size: 18px;
            transition: transform .18s ease;
        }

        .da-ai-attach:active {
            transform: scale(.92);
        }

        .da-ai-attach:disabled {
            opacity: .4;
            cursor: not-allowed;
        }

        .da-ai-composer-row {
            display: flex;
            align-items: center;
            gap: 9px;
        }

        .da-ai-counter {
            flex: 1;
            color: var(--text-light, #7FA096);
            font-size: 10.5px;
        }

        .da-ai-send {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            min-height: 48px;
            padding: 0 20px;
            border-radius: 15px;
            background: var(--gold-500, #E3C078);
            color: var(--navy-950, #071F1D);
            font-size: 14px;
            font-weight: 800;
            transition: transform .18s ease, opacity .18s ease;
        }

        .da-ai-send:active {
            transform: scale(.97);
        }

        .da-ai-send:disabled {
            opacity: .5;
            cursor: not-allowed;
        }

        .da-ai-scrim {
            position: fixed;
            inset: 0;
            z-index: 4100;
            background: rgba(4, 16, 15, .55);
            opacity: 0;
            pointer-events: none;
            transition: opacity .25s ease;
        }

        .da-ai-scrim.open {
            opacity: 1;
            pointer-events: auto;
        }

        .da-ai-drawer {
            position: fixed;
            top: 0;
            bottom: 0;
            right: 0;
            z-index: 4200;
            width: min(320px, 86%);
            display: flex;
            flex-direction: column;
            padding:
                calc(14px + env(safe-area-inset-top))
                14px
                calc(14px + env(safe-area-inset-bottom));
            background: var(--navy-950, #071F1D);
            border-left: 1px solid var(--border, rgba(241,246,243,.09));
            transform: translateX(100%);
            transition: transform .28s cubic-bezier(.2,.8,.2,1);
        }

        .da-ai-drawer.open {
            transform: translateX(0);
        }

        .da-ai-drawer-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 12px;
        }

        .da-ai-drawer-head strong {
            color: var(--text-primary, #F1F6F3);
            font-size: 15px;
        }

        .da-ai-new {
            padding: 9px 13px;
            border-radius: 12px;
            background: var(--green-600, #2E9E83);
            color: #FFFFFF;
            font-size: 12.5px;
            font-weight: 700;
            transition: transform .18s ease;
        }

        .da-ai-new:active {
            transform: scale(.96);
        }

        .da-ai-chat-list {
            flex: 1;
            overflow-y: auto;
            display: grid;
            gap: 8px;
            align-content: start;
        }

        .da-ai-chat-entry {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 10px;
            border-radius: 13px;
            background: var(--navy-800, #123836);
            border: 1px solid var(--border, rgba(241,246,243,.09));
        }

        .da-ai-chat-entry.active {
            border-color: var(--green-600, #2E9E83);
        }

        .da-ai-open-chat {
            flex: 1;
            min-width: 0;
            overflow: hidden;
            background: transparent;
            color: var(--text-primary, #F1F6F3);
            font: inherit;
            font-size: 13px;
            text-align: right;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .da-ai-delete {
            width: 32px;
            height: 32px;
            flex-shrink: 0;
            border-radius: 10px;
            background: transparent;
            color: var(--da-danger, #E5A09A);
            font-size: 17px;
        }

        .da-ai-privacy {
            margin-top: 12px;
            color: var(--text-light, #7FA096);
            font-size: 11px;
            line-height: 1.8;
        }

        .da-ai-empty-history {
            padding: 12px;
            color: var(--text-secondary, #A3BFB5);
            font-size: 12px;
            text-align: center;
        }

        .da-ai-lightbox {
            position: fixed;
            inset: 0;
            z-index: 5000;
            background: rgba(0,0,0,.92);
            display: grid;
            place-items: center;
            padding: 20px;
            cursor: pointer;
        }

        .da-ai-lightbox img {
            max-width: 100%;
            max-height: 90vh;
            object-fit: contain;
            border-radius: 12px;
        }

        .da-ai-lightbox-close {
            position: absolute;
            top: calc(12px + env(safe-area-inset-top));
            left: 12px;
            width: 42px;
            height: 42px;
            border-radius: 50%;
            background: rgba(255,255,255,.15);
            border: 0;
            color: #fff;
            font-size: 18px;
            cursor: pointer;
        }

        .da-ai-privacy-scrim {
            position: fixed;
            inset: 0;
            z-index: 6000;
            background: rgba(0,0,0,.7);
            display: grid;
            place-items: center;
            padding: 20px;
            opacity: 0;
            transition: opacity .25s ease;
        }

        .da-ai-privacy-scrim.open {
            opacity: 1;
        }

        .da-ai-privacy-modal {
            width: 100%;
            max-width: 360px;
            padding: 24px 20px;
            border-radius: 20px;
            background: var(--navy-800, #123836);
            border: 1px solid var(--border, rgba(241,246,243,.09));
            text-align: center;
        }

        .da-ai-privacy-icon {
            width: 56px;
            height: 56px;
            margin: 0 auto 14px;
            border-radius: 50%;
            background: var(--gold-500, #E3C078);
            color: var(--navy-950, #071F1D);
            display: grid;
            place-items: center;
            font-size: 24px;
        }

        .da-ai-privacy-modal h3 {
            color: var(--text-primary, #F1F6F3);
            font-size: 17px;
            margin: 0 0 10px;
        }

        .da-ai-privacy-modal p {
            color: var(--text-secondary, #A3BFB5);
            font-size: 13px;
            line-height: 1.8;
            margin: 0 0 18px;
        }

        .da-ai-privacy-modal strong {
            color: var(--text-primary, #F1F6F3);
        }

        .da-ai-privacy-actions {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 10px;
        }

        .da-ai-privacy-cancel,
        .da-ai-privacy-confirm {
            padding: 11px;
            border-radius: 12px;
            border: 0;
            font: inherit;
            font-size: 14px;
            font-weight: 700;
            cursor: pointer;
        }

        .da-ai-privacy-cancel {
            background: var(--navy-700, #1B4744);
            color: var(--text-primary, #F1F6F3);
        }

        .da-ai-privacy-confirm {
            background: var(--gold-500, #E3C078);
            color: var(--navy-950, #071F1D);
        }

        .da-ai-toast {
            position: fixed;
            bottom: calc(100px + env(safe-area-inset-bottom));
            left: 50%;
            transform: translateX(-50%) translateY(20px);
            padding: 11px 18px;
            border-radius: 12px;
            background: var(--navy-700, #1B4744);
            color: var(--text-primary, #F1F6F3);
            font-size: 13px;
            opacity: 0;
            pointer-events: none;
            transition: opacity .2s ease, transform .2s ease;
            z-index: 7000;
            max-width: 85%;
            text-align: center;
        }

        .da-ai-toast.visible {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
        }

        @media (prefers-reduced-motion: reduce) {
            .da-ai-drawer,
            .da-ai-scrim,
            .da-ai-send,
            .da-ai-chip,
            .da-ai-iconbtn,
            .da-ai-privacy-scrim {
                transition: none !important;
            }

            .da-ai-typing .dot {
                animation: none !important;
            }
        }

        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       7. بناء شاشة المحادثة الكاملة
    ===================================================== */

    function buildLayer() {
        const layer = createElement("div", "da-ai-layer");
        layer.id = LAYER_ID;

        const topbar = createElement("div", "da-ai-topbar");

        const back = createElement("button", "da-ai-iconbtn");
        back.type = "button";
        back.setAttribute("aria-label", "العودة إلى التطبيق");
        back.appendChild(createIcon("fa-solid fa-arrow-right"));
        back.addEventListener("click", closeAndGoHome);

        const avatar = createElement("div", "da-ai-avatar");
        avatar.appendChild(
            createIcon("fa-solid fa-wand-magic-sparkles")
        );

        const topInfo = createElement("div", "da-ai-topinfo");

        topInfo.appendChild(
            createElement("strong", "", "مساعدك الذكي")
        );

        const status = createElement("div", "da-ai-status");
        status.append(
            createElement("span", "da-ai-status-dot"),
            createElement(
                "span",
                "da-ai-status-text",
                "جارٍ التحقق من الاتصال..."
            )
        );

        topInfo.appendChild(status);

        const chatsButton = createElement(
            "button",
            "da-ai-iconbtn"
        );
        chatsButton.type = "button";
        chatsButton.setAttribute(
            "aria-label",
            "سجل المحادثات"
        );
        chatsButton.appendChild(
            createIcon("fa-regular fa-comments")
        );
        chatsButton.addEventListener("click", () => {
            toggleDrawer();
        });

        topbar.append(back, avatar, topInfo, chatsButton);

        const messages = createElement(
            "div",
            "da-ai-messages"
        );
        messages.setAttribute("role", "log");
        messages.setAttribute("aria-live", "polite");

        const composer = createElement(
            "div",
            "da-ai-composer"
        );

        const previewArea = createElement("div", "da-ai-preview-area");

        const inputRow = createElement("div", "da-ai-input-row");

        const input = createElement(
            "textarea",
            "da-ai-input"
        );
        input.placeholder = "اكتبي رسالتك هنا...";
        input.setAttribute("aria-label", "نص الرسالة");
        input.setAttribute(
            "maxlength",
            String(MAX_MESSAGE_LENGTH)
        );

        input.addEventListener("input", () => {
            input.style.height = "auto";
            input.style.height =
                Math.min(input.scrollHeight, 140) + "px";

            if (elements.counter) {
                elements.counter.textContent =
                    `${input.value.length}/${MAX_MESSAGE_LENGTH}`;
            }
        });

        input.addEventListener("keydown", event => {
            if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                sendMessage();
            }
        });

        const attachBtn = createElement(
            "button",
            "da-ai-attach"
        );
        attachBtn.type = "button";
        attachBtn.setAttribute("aria-label", "إرفاق صورة");
        attachBtn.appendChild(createIcon("fa-solid fa-paperclip"));
        attachBtn.addEventListener("click", triggerImagePicker);

        const fileInput = document.createElement("input");
        fileInput.type = "file";
        fileInput.accept = "image/jpeg,image/png,image/webp";
        fileInput.style.display = "none";
        fileInput.addEventListener("change", handleImageSelect);

        inputRow.append(input, attachBtn, fileInput);

        const row = createElement(
            "div",
            "da-ai-composer-row"
        );

        const counter = createElement(
            "small",
            "da-ai-counter",
            `0/${MAX_MESSAGE_LENGTH}`
        );

        const send = createElement(
            "button",
            "da-ai-send"
        );
        send.type = "button";
        send.append(
            createElement("span", "", "إرسال"),
            createIcon("fa-solid fa-paper-plane")
        );

        send.addEventListener("click", sendMessage);

        row.append(counter, send);
        composer.append(previewArea, inputRow, row);

        const scrim = createElement("div", "da-ai-scrim");
        scrim.addEventListener("click", () => {
            toggleDrawer(false);
        });

        const drawer = createElement("div", "da-ai-drawer");

        const drawerHead = createElement(
            "div",
            "da-ai-drawer-head"
        );

        drawerHead.appendChild(
            createElement("strong", "", "محادثاتي")
        );

        const newButton = createElement(
            "button",
            "da-ai-new",
            "＋ محادثة جديدة"
        );
        newButton.type = "button";
        newButton.addEventListener("click", () => {
            if (state.busy) return;

            createChat();
            render();
            toggleDrawer(false);

            if (elements.input) elements.input.focus();
        });

        drawerHead.appendChild(newButton);

        const chatList = createElement(
            "div",
            "da-ai-chat-list"
        );

        const privacy = createElement(
            "div",
            "da-ai-privacy",
            "تُحفظ المحادثات على هذا الجهاز، وتُرسل الرسائل عند الإرسال فقط عبر اتصال آمن بخدمة دعمي. لا تكتبي كلمات مرور أو معلومات حساسة."
        );

        drawer.append(drawerHead, chatList, privacy);

        layer.append(topbar, messages, composer, scrim, drawer);

        elements = {
            root: layer,
            chatList,
            messages,
            input,
            send,
            status,
            counter,
            drawer,
            scrim,
            fileInput,
            attachBtn,
            previewArea,
            lightbox: null
        };

        return layer;
    }

    function toggleDrawer(force) {
        if (!elements.drawer || !elements.scrim) return;

        const open = typeof force === "boolean"
            ? force
            : !elements.drawer.classList.contains("open");

        elements.drawer.classList.toggle("open", open);
        elements.scrim.classList.toggle("open", open);
    }

    function closeAndGoHome() {
        const layer = document.getElementById(LAYER_ID);

        if (layer) layer.remove();

        document.body.style.overflow = "";

        const back = document.querySelector(
            "#dynamic-page .back-button"
        );

        if (back) {
            back.click();
        }
    }

    /* =====================================================
       8. Lightbox للصور
    ===================================================== */

    function openImageLightbox(src) {
        closeImageLightbox();

        const lb = createElement("div", "da-ai-lightbox");
        lb.setAttribute("role", "dialog");
        lb.setAttribute("aria-label", "معاينة الصورة");

        const closeBtn = createElement("button", "da-ai-lightbox-close");
        closeBtn.type = "button";
        closeBtn.setAttribute("aria-label", "إغلاق");
        closeBtn.appendChild(createIcon("fa-solid fa-xmark"));

        const img = document.createElement("img");
        img.src = src;
        img.alt = "صورة بحجم كامل";

        closeBtn.addEventListener("click", closeImageLightbox);
        lb.addEventListener("click", (e) => {
            if (e.target === lb) closeImageLightbox();
        });

        lb.append(closeBtn, img);
        document.body.appendChild(lb);
        elements.lightbox = lb;
    }

    function closeImageLightbox() {
        if (elements.lightbox) {
            elements.lightbox.remove();
            elements.lightbox = null;
        }
    }

    /* =====================================================
       9. عرض الرسائل
    ===================================================== */

    function renderMessages() {
        const container = elements.messages;
        if (!container) return;

        container.replaceChildren();

        const chat = getActiveChat();

        if (!chat || !chat.messages.length) {
            const welcome = createElement(
                "div",
                "da-ai-welcome"
            );

            const icon = createElement(
                "div",
                "da-ai-welcome-icon"
            );
            icon.appendChild(
                createIcon("fa-solid fa-wand-magic-sparkles")
            );

            welcome.append(
                icon,
                createElement(
                    "strong",
                    "",
                    "مساعدك الذكي جاهز للإصغاء"
                ),
                createElement(
                    "p",
                    "",
                    "تحدثي عن يومك وأهدافك وما يشغلك، أو أرفقي صورة لأسألك عنها."
                )
            );

            const chips = createElement(
                "div",
                "da-ai-chips"
            );

            [
                "نظّم لي يومي خطوة بخطوة",
                "أشعر بتعب اليوم، ماذا أفعل؟",
                "ساعدني على تحديد أولوياتي"
            ].forEach(text => {
                const chip = createElement(
                    "button",
                    "da-ai-chip",
                    text
                );

                chip.type = "button";

                chip.addEventListener("click", () => {
                    if (!elements.input) return;

                    elements.input.value = text;
                    elements.input.dispatchEvent(
                        new Event("input")
                    );
                    elements.input.focus();
                });

                chips.appendChild(chip);
            });

            welcome.appendChild(chips);
            container.appendChild(welcome);

            return;
        }

        chat.messages.forEach(message => {
            const role = [
                "user",
                "assistant",
                "system"
            ].includes(message.role)
                ? message.role
                : "system";

            const bubble = createElement(
                "article",
                `da-ai-message ${role}`
            );

            if (Array.isArray(message.images) && message.images.length > 0) {
                message.images.forEach(imgSrc => {
                    const img = document.createElement("img");
                    img.className = "da-ai-message-image";
                    img.src = imgSrc;
                    img.alt = "صورة مرفقة";
                    img.addEventListener("click", () => {
                        openImageLightbox(imgSrc);
                    });
                    bubble.appendChild(img);
                });
            }

            if (message.text) {
                const textDiv = createElement("div", "", message.text);
                textDiv.style.whiteSpace = "pre-wrap";
                bubble.appendChild(textDiv);
            }

            bubble.appendChild(
                createElement(
                    "time",
                    "",
                    formatTime(message.createdAt)
                )
            );

            container.appendChild(bubble);
        });

        if (state.busy) {
            const typing = createElement(
                "div",
                "da-ai-typing"
            );

            typing.append(
                createElement("span", "dot"),
                createElement("span", "dot"),
                createElement("span", "dot"),
                createElement("span", "", "دعمي يجهّز الرد...")
            );

            container.appendChild(typing);
        }

        container.scrollTop = container.scrollHeight;
    }

    /* =====================================================
       10. قائمة المحادثات
    ===================================================== */

    function renderChatList() {
        const container = elements.chatList;
        if (!container) return;

        container.replaceChildren();

        if (!state.chats.length) {
            container.appendChild(
                createElement(
                    "div",
                    "da-ai-empty-history",
                    "لا توجد محادثات بعد."
                )
            );

            return;
        }

        state.chats.forEach(chat => {
            const row = createElement(
                "div",
                "da-ai-chat-entry" +
                (
                    chat.id === state.activeChatId
                        ? " active"
                        : ""
                )
            );

            const open = createElement(
                "button",
                "da-ai-open-chat",
                chat.title || "محادثة جديدة"
            );

            open.type = "button";

            open.addEventListener("click", () => {
                selectChat(chat.id);
                toggleDrawer(false);
            });

            const remove = createElement(
                "button",
                "da-ai-delete",
                "×"
            );

            remove.type = "button";
            remove.setAttribute(
                "aria-label",
                "حذف المحادثة"
            );

            remove.addEventListener("click", () => {
                deleteChat(chat.id);
            });

            row.append(open, remove);
            container.appendChild(row);
        });
    }

    /* =====================================================
       11. تحديث الواجهة
    ===================================================== */

    function render() {
        renderChatList();
        renderMessages();

        if (elements.send) {
            elements.send.disabled = state.busy;

            elements.send.querySelector("span").textContent =
                state.busy
                    ? "جارٍ الإرسال..."
                    : "إرسال";
        }

        if (elements.attachBtn) {
            elements.attachBtn.disabled = state.busy;
        }

        return true;
    }

    /* =====================================================
       12. تجهيز سجل المحادثة للإرسال
       السجل: نص فقط | الرسالة الحالية: نص + صور
    ===================================================== */

    function buildRequestPayload(chat) {
        const all = chat.messages.filter(
            m => m.role === "user" || m.role === "assistant"
        );

        const lastUser = [...all].reverse().find(m => m.role === "user");

        const history = all
            .filter(m => m !== lastUser)
            .slice(-MAX_HISTORY)
            .map(m => ({
                role: m.role,
                content: String(m.text || "").slice(0, MAX_MESSAGE_LENGTH)
            }));

        return {
            messages: history,
            message: lastUser ? String(lastUser.text || "").slice(0, MAX_MESSAGE_LENGTH) : "",
            images: lastUser && Array.isArray(lastUser.images) ? lastUser.images : []
        };
    }

    /* =====================================================
       13. قراءة رد النموذج
    ===================================================== */

    function extractAssistantReply(data) {
        if (!data || typeof data !== "object") {
            return "";
        }

        if (typeof data.reply === "string") {
            return data.reply.trim();
        }

        if (typeof data.output_text === "string") {
            return data.output_text.trim();
        }

        if (typeof data.response === "string") {
            return data.response.trim();
        }

        if (
            data.choices &&
            data.choices[0] &&
            data.choices[0].message &&
            typeof data.choices[0].message.content === "string"
        ) {
            return data.choices[0].message.content.trim();
        }

        if (
            data.message &&
            typeof data.message.content === "string"
        ) {
            return data.message.content.trim();
        }

        return "";
    }

    /* =====================================================
       14. إرسال الطلب إلى Supabase
    ===================================================== */

    async function requestAssistantReply(chat) {
        const client = getAuthClient();

        const payload = buildRequestPayload(chat);

        if (!payload.messages.length && !payload.message && !payload.images.length) {
            throw new Error("لا توجد رسائل لإرسالها.");
        }

        const result = await client.functions.invoke(
            FUNCTION_NAME,
            { body: payload }
        );

        if (result.error) {
            let serverMessage = "";

            try {
                const context = result.error.context;

                if (context && typeof context.json === "function") {
                    const body = await context.json();

                    serverMessage =
                        body.message ||
                        body.error ||
                        body.code ||
                        "";
                }
            } catch {
                // نستخدم رسالة الخطأ العامة عند تعذر قراءة الرد.
            }

            if (
                serverMessage.includes("AI_NOT_CONFIGURED") ||
                serverMessage.includes("لم يُفعّل")
            ) {
                throw new Error(
                    "الاتصال بالخادم يعمل، لكن مزوّد الذكاء الاصطناعي لم يُفعّل بعد."
                );
            }

            throw new Error(
                serverMessage ||
                result.error.message ||
                "تعذر الاتصال بخدمة دعمي."
            );
        }

        const data = result.data;

        if (!data || data.ok === false) {
            const code = data && data.code;

            if (code === "AI_NOT_CONFIGURED") {
                throw new Error(
                    "خدمة الاتصال جاهزة، لكن نموذج الذكاء الاصطناعي لم يُفعّل على الخادم بعد."
                );
            }

            throw new Error(
                (data && data.message) ||
                "لم يصل رد صالح من الخادم."
            );
        }

        const reply = extractAssistantReply(data);

        if (!reply) {
            throw new Error(
                "وصل رد من الخادم، لكن لم أتمكن من قراءة نص الإجابة."
            );
        }

        return reply;
    }

    /* =====================================================
       15. إرسال وحفظ الرسائل
    ===================================================== */

    async function sendMessage() {
        if (state.busy) return false;

        const input = elements.input;
        if (!input) return false;

        const messageText = input.value.trim();
        const pendingImages = [...state.pendingImages];

        if (!messageText && pendingImages.length === 0) {
            input.focus();
            return false;
        }

        if (messageText.length > MAX_MESSAGE_LENGTH) {
            setStatus(
                "الرسالة أطول من الحد المسموح.",
                "error"
            );
            return false;
        }

        let chat = getActiveChat();

        if (!chat) {
            chat = createChat();
        }

        const userMessage = {
            id: createId(),
            role: "user",
            text: messageText,
            images: pendingImages,
            createdAt: new Date().toISOString()
        };

        chat.messages.push(userMessage);

        if (chat.title === "محادثة جديدة") {
            chat.title = messageText.length > 32
                ? messageText.slice(0, 32) + "..."
                : "رسالة مع صورة";
        }

        chat.updatedAt = new Date().toISOString();

        const saved = saveChats();

        if (!saved) {
            chat.messages.pop();

            setStatus(
                "تعذر حفظ الرسالة على الجهاز.",
                "error"
            );

            return false;
        }

        input.value = "";
        input.style.height = "auto";
        state.pendingImages = [];
        renderImagePreview();

        if (elements.counter) {
            elements.counter.textContent =
                `0/${MAX_MESSAGE_LENGTH}`;
        }

        state.busy = true;

        setStatus("جارٍ إرسال رسالتك...", "info");
        render();

        try {
            const reply = await requestAssistantReply(chat);

            chat.messages.push({
                id: createId(),
                role: "assistant",
                text: reply,
                images: [],
                createdAt: new Date().toISOString()
            });

            chat.updatedAt = new Date().toISOString();

            saveChats();

            setStatus(
                "وصل رد دعمي بنجاح.",
                "success"
            );

        } catch (error) {
            console.error("DA3MI AI request:", error);

            const errorText = error && error.message
                ? error.message
                : "حدث خطأ غير متوقع أثناء الاتصال.";

            chat.messages.push({
                id: createId(),
                role: "system",
                text: errorText,
                images: [],
                createdAt: new Date().toISOString()
            });

            chat.updatedAt = new Date().toISOString();

            saveChats();

            setStatus(
                "تعذر إكمال الطلب.",
                "error"
            );

        } finally {
            state.busy = false;
            render();

            if (elements.input) {
                elements.input.focus();
            }
        }

        return true;
    }

    /* =====================================================
       16. تركيب الوحدة
    ===================================================== */

    function mount(root) {
        const page = root instanceof Element
            ? root
            : document.querySelector(".page-container");

        if (!page) {
            console.error(
                "DA3MI AI: لم يتم العثور على حاوية صفحة المساعد."
            );

            return false;
        }

        initialize();
        installStyles();

        document.getElementById(LAYER_ID)?.remove();
        closeImageLightbox();

        Array.from(page.children).forEach(child => {
            if (!child.classList.contains("back-button")) {
                child.remove();
            }
        });

        if (!state.chats.length) {
            createChat();
        } else if (!getActiveChat()) {
            state.activeChatId = state.chats[0].id;
        }

        document.body.appendChild(buildLayer());
        document.body.style.overflow = "hidden";

        state.mountedRoot = page;

        render();
        checkConnection();

        if (elements.input) elements.input.focus();

        return true;
    }

    /* =====================================================
       17. فحص جاهزية المصادقة
    ===================================================== */

    async function checkConnection() {
        try {
            const auth = window.DA3MI_AUTH;

            if (!auth || !auth.getSession) {
                setStatus(
                    "خدمة تسجيل الدخول غير جاهزة.",
                    "error"
                );
                return false;
            }

            const session = await auth.getSession();

            if (!session) {
                setStatus(
                    "يرجى تسجيل الدخول أولاً.",
                    "error"
                );
                return false;
            }

            setStatus(
                "متصل وبحالة جاهزية.",
                "success"
            );

            return true;

        } catch (error) {
            console.error(
                "DA3MI AI connection check:",
                error
            );

            setStatus(
                "تعذر التحقق من الاتصال.",
                "error"
            );

            return false;
        }
    }

    /* =====================================================
       18. تهيئة النظام
    ===================================================== */

    function initialize() {
        if (state.initialized) return true;

        state.chats = loadChats();

        if (state.chats.length) {
            state.activeChatId = state.chats[0].id;
        }

        checkPrivacyAcknowledgment();

        state.initialized = true;

        return true;
    }

    /* =====================================================
       19. معلومات حالة الوحدة
    ===================================================== */

    function getStatus() {
        return {
            initialized: state.initialized,
            mounted: Boolean(state.mountedRoot),
            chatsCount: state.chats.length,
            activeChatId: state.activeChatId,
            busy: state.busy,
            aiConnected: false,
            providerConfigured: false
        };
    }

    /* =====================================================
       20. الواجهة العامة
    ===================================================== */

    return Object.freeze({
        initialize,
        mount,
        render,
        createChat,
        selectChat,
        sendMessage,
        deleteChat,
        getStatus,
        checkConnection,
        close: closeAndGoHome
    });

})();

/* =========================================================
   21. تسجيل الوحدة عالمياً
   ========================================================= */

window.Da3miAssistant = Da3miAssistant;
window.Da3miAI = Da3miAssistant;
window.DA3MI_AI = Da3miAssistant;