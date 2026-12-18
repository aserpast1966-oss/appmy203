
/* =========================================================
   DA3MI R — AI ASSISTANT SYSTEM
   الإصدار 3.0
   ربط المحادثات مع Supabase Edge Function
   Supabase Auth + Functions
   JavaScript Vanilla
   ========================================================= */

"use strict";

const Da3miAssistant = (() => {

    const STORAGE_KEY = "DA3MI_R_AI_CHATS_V1";
    const STYLE_ID = "da3mi-ai-styles";
    const FUNCTION_NAME = "da3mi-ai";
    const MAX_MESSAGE_LENGTH = 4000;
    const MAX_HISTORY = 20;

    const state = {
        chats: [],
        activeChatId: null,
        initialized: false,
        mountedRoot: null,
        busy: false
    };

    let elements = {
        root: null,
        chatList: null,
        messages: null,
        input: null,
        send: null,
        status: null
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
        } else {
            elements.status.textContent = message;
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

            return false;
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
            "هل تريد حذف هذه المحادثة نهائياً؟"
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
       4. تصميم الواجهة
    ===================================================== */

    function installStyles() {
        if (document.getElementById(STYLE_ID)) return;

        const style = document.createElement("style");
        style.id = STYLE_ID;

        style.textContent = `

        .da-ai {
            display: grid;
            gap: 16px;
            width: 100%;
            min-width: 0;
            direction: rtl;
            color: var(--text-primary, #172b3b);
        }

        .da-ai *,
        .da-ai *::before,
        .da-ai *::after {
            box-sizing: border-box;
        }

        .da-ai-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            flex-wrap: wrap;
        }

        .da-ai-brand {
            display: flex;
            align-items: center;
            gap: 12px;
        }

        .da-ai-logo {
            width: 48px;
            height: 48px;
            flex-shrink: 0;
            border-radius: 16px;
            display: grid;
            place-items: center;
            color: #fff;
            background: linear-gradient(135deg,#28784d,#174b37);
            font-size: 22px;
            box-shadow: 0 7px 18px #1c70402a;
        }

        .da-ai-brand h3 {
            margin: 0 0 4px;
            font-size: 18px;
            color: var(--text-primary, #172b3b);
        }

        .da-ai-brand p {
            margin: 0;
            color: var(--text-secondary, #777);
            font-size: 12px;
        }

        .da-ai-status {
            display: flex;
            align-items: center;
            gap: 7px;
            padding: 8px 11px;
            border-radius: 30px;
            background: #fff3df;
            color: #96651d;
            font-size: 12px;
        }

        .da-ai-status[data-type="error"] {
            background: #fff0ef;
            color: #a53e38;
        }

        .da-ai-status[data-type="success"] {
            background: #e8f4ec;
            color: #267347;
        }

        .da-ai-status-dot {
            width: 8px;
            height: 8px;
            flex-shrink: 0;
            border-radius: 50%;
            background: #d99a37;
        }

        .da-ai-layout {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 14px;
        }

        .da-ai-sidebar,
        .da-ai-main {
            min-width: 0;
            background: var(--white, #fff);
            border: 1px solid var(--border-color, #e8e8e8);
            border-radius: 19px;
            overflow: hidden;
        }

        .da-ai-sidebar {
            padding: 14px;
        }

        .da-ai-sidebar-title {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 12px;
        }

        .da-ai-sidebar-title strong {
            font-size: 14px;
        }

        .da-ai-new,
        .da-ai-send {
            border: 0;
            border-radius: 11px;
            padding: 10px 14px;
            color: #fff;
            background: var(--green-600, #368957);
            font: inherit;
            cursor: pointer;
            transition: transform .15s ease, opacity .15s ease;
        }

        .da-ai-new:active,
        .da-ai-send:active {
            transform: scale(.97);
        }

        .da-ai-chat-list {
            display: grid;
            gap: 7px;
            max-height: 230px;
            overflow-y: auto;
        }

        .da-ai-chat-entry {
            display: flex;
            align-items: center;
            gap: 7px;
            width: 100%;
            padding: 9px;
            border: 1px solid transparent;
            border-radius: 11px;
            background: var(--cream-50, #fafaf8);
            color: var(--text-primary, #172b3b);
        }

        .da-ai-chat-entry.active {
            border-color: var(--green-600, #368957);
            background: var(--green-100, #e8f4ec);
        }

        .da-ai-open-chat {
            flex: 1;
            min-width: 0;
            padding: 3px;
            overflow: hidden;
            border: 0;
            background: transparent;
            color: inherit;
            text-align: right;
            text-overflow: ellipsis;
            white-space: nowrap;
            font: inherit;
            font-size: 13px;
            cursor: pointer;
        }

        .da-ai-delete {
            flex-shrink: 0;
            border: 0;
            padding: 5px 8px;
            border-radius: 8px;
            color: #b63d36;
            background: transparent;
            cursor: pointer;
            font-size: 19px;
        }

        .da-ai-delete:active {
            background: #fff0ef;
        }

        .da-ai-main {
            display: flex;
            flex-direction: column;
            min-height: 450px;
        }

        .da-ai-main-top {
            padding: 14px 16px;
            border-bottom: 1px solid var(--border-color, #eee);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }

        .da-ai-main-top strong {
            font-size: 14px;
        }

        .da-ai-main-top small {
            color: var(--text-secondary, #888);
        }

        .da-ai-messages {
            flex: 1;
            min-height: 280px;
            max-height: 460px;
            overflow-y: auto;
            padding: 16px;
            display: flex;
            flex-direction: column;
            gap: 13px;
            background: var(--cream-50, #fbfaf7);
        }

        .da-ai-welcome {
            margin: auto;
            max-width: 330px;
            padding: 20px 10px;
            text-align: center;
            color: var(--text-secondary, #777);
            line-height: 1.9;
        }

        .da-ai-welcome-icon {
            width: 64px;
            height: 64px;
            margin: 0 auto 13px;
            display: grid;
            place-items: center;
            border-radius: 22px;
            background: var(--green-100, #e8f4ec);
            color: var(--green-700, #267347);
            font-size: 27px;
        }

        .da-ai-welcome strong {
            color: var(--text-primary, #172b3b);
        }

        .da-ai-message {
            max-width: 88%;
            padding: 12px 14px;
            border-radius: 15px;
            line-height: 1.8;
            overflow-wrap: anywhere;
            font-size: 14px;
        }

        .da-ai-message.user {
            align-self: flex-start;
            color: #fff;
            background: var(--navy-800, #23394e);
            border-bottom-right-radius: 4px;
        }

        .da-ai-message.assistant {
            align-self: flex-end;
            color: #183c2b;
            background: #e8f4ec;
            border: 1px solid #d5e9db;
            border-bottom-left-radius: 4px;
        }

        .da-ai-message.system {
            align-self: center;
            width: 100%;
            max-width: 100%;
            color: #805c24;
            background: #fff3df;
            border: 1px solid #f1dfbf;
            font-size: 12px;
        }

        .da-ai-message time {
            display: block;
            margin-top: 6px;
            opacity: .65;
            font-size: 10px;
        }

        .da-ai-composer {
            padding: 13px;
            display: grid;
            gap: 9px;
            border-top: 1px solid var(--border-color, #eee);
            background: var(--white, #fff);
        }

        .da-ai-input {
            width: 100%;
            min-height: 90px;
            max-height: 200px;
            resize: vertical;
            padding: 12px;
            border: 1px solid var(--border-color, #ddd);
            border-radius: 13px;
            background: var(--cream-50, #fff);
            color: var(--text-primary, #172b3b);
            font: inherit;
            line-height: 1.7;
            outline: none;
            user-select: text;
            -webkit-user-select: text;
        }

        .da-ai-input:focus {
            border-color: var(--green-600, #368957);
            box-shadow: 0 0 0 3px #36895718;
        }

        .da-ai-composer-bottom {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
        }

        .da-ai-composer-bottom small {
            color: var(--text-secondary, #888);
            font-size: 11px;
        }

        .da-ai-send:disabled,
        .da-ai-new:disabled {
            opacity: .55;
            cursor: not-allowed;
        }

        .da-ai-empty-history {
            padding: 12px;
            text-align: center;
            color: var(--text-secondary, #888);
            font-size: 12px;
        }

        .da-ai-privacy {
            padding: 12px;
            border-radius: 12px;
            background: var(--green-100, #e8f4ec);
            color: var(--green-700, #267347);
            font-size: 12px;
            line-height: 1.8;
        }

        .da-ai-typing {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            color: #267347;
            font-size: 13px;
        }

        .da-ai-typing span {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: #368957;
            animation: daAiPulse 1s infinite alternate;
        }

        .da-ai-typing span:nth-child(2) {
            animation-delay: .2s;
        }

        .da-ai-typing span:nth-child(3) {
            animation-delay: .4s;
        }

        @keyframes daAiPulse {
            from { opacity: .3; transform: translateY(0); }
            to { opacity: 1; transform: translateY(-4px); }
        }

        @media (min-width: 700px) {
            .da-ai-layout {
                grid-template-columns: 220px minmax(0, 1fr);
                align-items: stretch;
            }

            .da-ai-sidebar {
                grid-column: 2;
                grid-row: 1;
            }

            .da-ai-main {
                grid-column: 1;
                grid-row: 1;
            }

            .da-ai-chat-list {
                max-height: 350px;
            }
        }

        @media (max-width: 390px) {
            .da-ai-status {
                font-size: 10px;
            }

            .da-ai-message {
                max-width: 95%;
            }
        }

        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       5. إنشاء واجهة المساعد
    ===================================================== */

    function buildInterface() {
        const wrapper = createElement("div", "da-ai");

        const header = createElement("div", "da-ai-header");
        const brand = createElement("div", "da-ai-brand");
        const logo = createElement("div", "da-ai-logo", "✦");

        const brandText = createElement("div");

        brandText.append(
            createElement("h3", "", "دعمي الذكي"),
            createElement(
                "p",
                "",
                "مساحة للحوار وتنظيم الأفكار"
            )
        );

        brand.append(logo, brandText);

        const status = createElement("div", "da-ai-status");
        status.append(
            createElement("span", "da-ai-status-dot"),
            createElement(
                "span",
                "da-ai-status-text",
                "جارٍ التحقق من الاتصال..."
            )
        );

        header.append(brand, status);

        const layout = createElement("div", "da-ai-layout");
        const sidebar = createElement("aside", "da-ai-sidebar");

        const sidebarTitle = createElement(
            "div",
            "da-ai-sidebar-title"
        );

        sidebarTitle.append(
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

            if (elements.input) elements.input.focus();
        });

        sidebarTitle.appendChild(newButton);

        const chatList = createElement("div", "da-ai-chat-list");

        const main = createElement("section", "da-ai-main");
        const mainTop = createElement("div", "da-ai-main-top");

        mainTop.append(
            createElement("strong", "", "المحادثة"),
            createElement("small", "", "DA3MI R")
        );

        const messages = createElement("div", "da-ai-messages");
        const composer = createElement("div", "da-ai-composer");

        const input = createElement("textarea", "da-ai-input");
        input.placeholder = "اكتبي رسالتك هنا...";
        input.setAttribute("aria-label", "نص الرسالة");
        input.setAttribute("maxlength", String(MAX_MESSAGE_LENGTH));

        const composerBottom = createElement(
            "div",
            "da-ai-composer-bottom"
        );

        composerBottom.append(
            createElement(
                "small",
                "",
                "لا ترسلي كلمات المرور أو المعلومات الحساسة."
            )
        );

        const send = createElement(
            "button",
            "da-ai-send",
            "إرسال الرسالة"
        );

        send.type = "button";
        composerBottom.appendChild(send);

        composer.append(input, composerBottom);
        main.append(mainTop, messages, composer);
        sidebar.append(sidebarTitle, chatList);
        layout.append(sidebar, main);

        const privacy = createElement(
            "div",
            "da-ai-privacy",
            "تُرسل الرسائل إلى خدمة دعمي عبر اتصال آمن عند الإرسال. تُحفظ نسخة من المحادثات على هذا الجهاز. لا تكتبي كلمات المرور أو المعلومات الشخصية الحساسة."
        );

        wrapper.append(header, layout, privacy);

        elements = {
            root: wrapper,
            chatList,
            messages,
            input,
            send,
            status
        };

        send.addEventListener("click", sendMessage);

        input.addEventListener("keydown", event => {
            if (
                event.key === "Enter" &&
                !event.shiftKey
            ) {
                event.preventDefault();
                sendMessage();
            }
        });

        return wrapper;
    }

    /* =====================================================
       6. عرض الرسائل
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

            welcome.append(
                createElement(
                    "div",
                    "da-ai-welcome-icon",
                    "✦"
                ),
                createElement(
                    "strong",
                    "",
                    "مرحباً بك في دعمي R"
                ),
                createElement(
                    "p",
                    "",
                    "ابدئي محادثة جديدة واكتبي أفكارك. يمكنك العودة إلى محادثاتك لاحقاً."
                )
            );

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

            const messageText = createElement(
                "div",
                "",
                message.text
            );

            messageText.style.whiteSpace = "pre-wrap";

            const time = createElement(
                "time",
                "",
                formatTime(message.createdAt)
            );

            bubble.append(messageText, time);
            container.appendChild(bubble);
        });

        if (state.busy) {
            const typing = createElement(
                "div",
                "da-ai-typing"
            );

            typing.append(
                createElement("span"),
                createElement("span"),
                createElement("span"),
                createElement("span", "", "دعمي يجهّز الرد...")
            );

            container.appendChild(typing);
        }

        container.scrollTop = container.scrollHeight;
    }

    /* =====================================================
       7. قائمة المحادثات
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
       8. تحديث الواجهة
    ===================================================== */

    function render() {
        renderChatList();
        renderMessages();

        if (elements.send) {
            elements.send.disabled = state.busy;
            elements.send.textContent = state.busy
                ? "جارٍ الإرسال..."
                : "إرسال الرسالة";
        }

        return true;
    }

    /* =====================================================
       9. تجهيز سجل المحادثة للإرسال
    ===================================================== */

    function prepareMessages(chat) {
        return chat.messages
            .filter(message =>
                message.role === "user" ||
                message.role === "assistant"
            )
            .slice(-MAX_HISTORY)
            .map(message => ({
                role: message.role,
                content: String(message.text).slice(
                    0,
                    MAX_MESSAGE_LENGTH
                )
            }));
    }

    /* =====================================================
       10. قراءة رد النموذج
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
       11. إرسال الطلب إلى Supabase
    ===================================================== */

    async function requestAssistantReply(chat) {
        const client = getAuthClient();

        /*
         * Supabase Functions.invoke يستخدم جلسة المستخدم
         * الحالية تلقائياً، ويرسل رمز الدخول ومفتاح المشروع.
         *
         * لا يوجد مفتاح OpenAI داخل التطبيق.
         */

        const messages = prepareMessages(chat);

        if (!messages.length) {
            throw new Error("لا توجد رسائل لإرسالها.");
        }

        const result = await client.functions.invoke(
            FUNCTION_NAME,
            {
                body: {
                    messages
                }
            }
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
       12. إرسال وحفظ الرسائل
    ===================================================== */

    async function sendMessage() {
        if (state.busy) return false;

        const input = elements.input;
        if (!input) return false;

        const messageText = input.value.trim();

        if (!messageText) {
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
            createdAt: new Date().toISOString()
        };

        chat.messages.push(userMessage);

        if (chat.title === "محادثة جديدة") {
            chat.title = messageText.length > 32
                ? messageText.slice(0, 32) + "..."
                : messageText;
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
        state.busy = true;

        setStatus("جارٍ إرسال رسالتك...", "info");
        render();

        try {
            const reply = await requestAssistantReply(chat);

            chat.messages.push({
                id: createId(),
                role: "assistant",
                text: reply,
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
       13. تركيب الوحدة داخل app.js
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

        const existing = page.querySelector(".da-ai");

        if (existing) {
            state.mountedRoot = page;

            elements = {
                root: existing,
                chatList: existing.querySelector(
                    ".da-ai-chat-list"
                ),
                messages: existing.querySelector(
                    ".da-ai-messages"
                ),
                input: existing.querySelector(
                    ".da-ai-input"
                ),
                send: existing.querySelector(
                    ".da-ai-send"
                ),
                status: existing.querySelector(
                    ".da-ai-status"
                )
            };

            render();
            return true;
        }

        Array.from(page.children).forEach(child => {
            const keep =
                child.classList.contains("page-heading") ||
                child.classList.contains("back-button") ||
                child.classList.contains("page-header");

            if (!keep) child.remove();
        });

        if (!state.chats.length) {
            createChat();
        } else if (!getActiveChat()) {
            state.activeChatId = state.chats[0].id;
        }

        const interfaceElement = buildInterface();

        page.appendChild(interfaceElement);
        state.mountedRoot = page;

        render();

        checkConnection();

        return true;
    }

    /* =====================================================
       14. فحص جاهزية المصادقة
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
                "تم التحقق من حسابك. جاهز للإرسال.",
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
       15. تهيئة النظام
    ===================================================== */

    function initialize() {
        if (state.initialized) return true;

        state.chats = loadChats();

        if (state.chats.length) {
            state.activeChatId = state.chats[0].id;
        }

        state.initialized = true;

        return true;
    }

    /* =====================================================
       16. معلومات حالة الوحدة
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
       17. الواجهة العامة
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
        checkConnection
    });

})();

/* =========================================================
   18. تسجيل الوحدة عالمياً
   ========================================================= */

window.Da3miAssistant = Da3miAssistant;
window.Da3miAI = Da3miAssistant;
window.DA3MI_AI = Da3miAssistant;
