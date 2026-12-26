/* =========================================================
   DA3MI R — AUTH GATE
   الإصدار 2.0
   شاشة الترحيب + المصادقة + وضع الزائر
   Supabase Auth + Functions
   ========================================================= */

(() => {
  "use strict";

  const SUPABASE_URL =
    "https://fknrztfdbmlzcxgpczfq.supabase.co";

  const SUPABASE_KEY =
    "sb_publishable_3Ab8YdRcGfsSt__4ORRq9g__tijh_S6";

  const GUEST_KEY = "DA3MI_R_GUEST";
  const STYLE_ID = "da3mi-auth-styles";

  let client;
  let mode = "welcome";
  let busy = false;

  const redirectUrl = () => {
    const origin = window.location.origin;
    return origin && origin !== "null" &&
      /^https?:\/\//i.test(origin) ? origin : undefined;
  };

  function loadSupabase() {
    return new Promise((resolve, reject) => {
      if (window.supabase?.createClient) {
        resolve();
        return;
      }

      const script = document.createElement("script");
      script.src =
        "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.onload = resolve;
      script.onerror = () =>
        reject(new Error("تعذر تحميل مكتبة المصادقة."));
      document.head.appendChild(script);
    });
  }

  function addStyles() {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement("style");
    style.id = STYLE_ID;

    style.textContent = `
      #da3mi-auth-root {
        position: fixed;
        inset: 0;
        z-index: 999999;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 18px;
        background: var(--navy-900, #0B2B29);
        font-family: var(--font-main, Tajawal), sans-serif;
        direction: rtl;
        color: var(--text-primary, #F1F6F3);
        overflow-y: auto;
      }

      #da3mi-auth-root * { box-sizing: border-box; }

      .da-auth-card {
        width: 100%;
        max-width: 440px;
        padding: 30px 22px;
        border: 1px solid var(--border, rgba(241,246,243,.09));
        border-radius: 24px;
        background: var(--navy-800, #123836);
        box-shadow: var(--shadow-lg, 0 16px 45px rgba(0,0,0,.38));
      }

      .da-auth-logo {
        width: 62px;
        height: 62px;
        display: grid;
        place-items: center;
        margin: 0 auto 16px;
        border-radius: 20px;
        background: var(--navy-700, #1B4744);
        border: 1px solid var(--border, rgba(241,246,243,.09));
        color: var(--gold-400, #F0D69A);
        font-size: 28px;
        font-weight: 900;
      }

      .da-auth-card h2 {
        margin: 0 0 8px;
        text-align: center;
        font-size: 26px;
        color: var(--text-primary, #F1F6F3);
      }

      .da-auth-card h2 span {
        color: var(--gold-400, #F0D69A);
      }

      .da-auth-sub {
        margin: 0 0 22px;
        text-align: center;
        color: var(--text-secondary, #A3BFB5);
        font-size: 14px;
        line-height: 1.8;
      }

      .da-auth-field {
        display: block;
        margin-bottom: 14px;
        color: var(--text-primary, #F1F6F3);
        font-size: 14px;
      }

      .da-auth-field input {
        width: 100%;
        margin-top: 7px;
        padding: 13px 14px;
        border: 1px solid var(--border, rgba(241,246,243,.12));
        border-radius: 12px;
        outline: none;
        background: var(--cream-50, #0E3330);
        color: var(--text-primary, #F1F6F3);
        font: inherit;
        direction: ltr;
        text-align: left;
      }

      .da-auth-field input:focus {
        border-color: var(--green-600, #2E9E83);
        box-shadow: 0 0 0 3px rgba(46,158,131,.18);
      }

      .da-auth-main {
        width: 100%;
        padding: 14px;
        border: 0;
        border-radius: 12px;
        background: var(--gold-500, #E3C078);
        color: var(--navy-950, #071F1D);
        font: inherit;
        font-size: 16px;
        font-weight: 800;
        cursor: pointer;
        transition: transform .18s ease;
      }

      .da-auth-main:active {
        transform: scale(.98);
      }

      .da-auth-main:disabled {
        opacity: .6;
        cursor: wait;
      }

      .da-auth-secondary {
        width: 100%;
        padding: 13px;
        border: 1px solid var(--border, rgba(241,246,243,.12));
        border-radius: 12px;
        background: var(--navy-700, #1B4744);
        color: var(--text-primary, #F1F6F3);
        font: inherit;
        font-size: 15px;
        font-weight: 700;
        cursor: pointer;
        margin-top: 10px;
        transition: transform .18s ease;
      }

      .da-auth-secondary:active {
        transform: scale(.98);
      }

      .da-auth-ghost {
        width: 100%;
        padding: 12px;
        border: 0;
        border-radius: 12px;
        background: transparent;
        color: var(--text-secondary, #A3BFB5);
        font: inherit;
        font-size: 14px;
        cursor: pointer;
        margin-top: 8px;
      }

      .da-auth-links {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        margin-top: 16px;
      }

      .da-auth-link {
        border: 0;
        background: none;
        color: var(--gold-400, #F0D69A);
        font: inherit;
        font-size: 13px;
        cursor: pointer;
      }

      .da-auth-message {
        min-height: 22px;
        margin-top: 14px;
        color: var(--gold-400, #F0D69A);
        text-align: center;
        font-size: 13px;
        line-height: 1.7;
      }

      .da-auth-note {
        margin-top: 16px;
        color: var(--text-light, #7FA096);
        text-align: center;
        font-size: 11.5px;
        line-height: 1.8;
      }

      /* شاشة الترحيب */
      .da-welcome {
        width: 100%;
        max-width: 440px;
        padding: 28px 22px;
        display: grid;
        gap: 18px;
        justify-items: center;
        text-align: center;
      }

      .da-welcome-logo {
        width: 92px;
        height: 92px;
        display: grid;
        place-items: center;
        border-radius: 26px;
        background: var(--navy-800, #123836);
        border: 1px solid var(--border, rgba(241,246,243,.09));
        color: var(--gold-400, #F0D69A);
        font-size: 40px;
        box-shadow: var(--shadow-lg, 0 16px 45px rgba(0,0,0,.38));
        animation: daWelcomeFloat 2.6s ease-in-out infinite;
      }

      @keyframes daWelcomeFloat {
        0%, 100% { transform: translateY(0); }
        50% { transform: translateY(-8px); }
      }

      .da-welcome-title {
        font-size: 30px;
        font-weight: 900;
        color: var(--text-primary, #F1F6F3);
        margin: 0;
      }

      .da-welcome-title span {
        color: var(--gold-400, #F0D69A);
      }

      .da-welcome-sub {
        color: var(--text-secondary, #A3BFB5);
        font-size: 14px;
        line-height: 1.8;
        margin: 0;
      }

      .da-welcome-robot {
        width: 100%;
        padding: 20px 16px;
        border-radius: 22px;
        background: var(--navy-800, #123836);
        border: 1px solid var(--border, rgba(241,246,243,.09));
        display: grid;
        gap: 12px;
        justify-items: center;
      }

      .da-welcome-robot-icon {
        font-size: 60px;
        line-height: 1;
      }

      .da-welcome-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        justify-content: center;
      }

      .da-welcome-chip {
        padding: 7px 12px;
        border-radius: 999px;
        background: var(--navy-700, #1B4744);
        border: 1px solid var(--border, rgba(241,246,243,.09));
        color: var(--green-700, #8FE3CF);
        font-size: 11.5px;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }

      .da-welcome-greeting {
        font-size: 20px;
        font-weight: 800;
        color: var(--text-primary, #F1F6F3);
        margin: 4px 0 0;
      }

      .da-welcome-greeting-sub {
        color: var(--text-secondary, #A3BFB5);
        font-size: 13px;
        line-height: 1.8;
        margin: 0;
      }

      .da-welcome-actions {
        width: 100%;
        display: grid;
        gap: 10px;
      }

      .da-welcome-footer {
        color: var(--text-light, #7FA096);
        font-size: 11px;
        line-height: 1.8;
        margin: 0;
      }

      .da-welcome-footer i {
        color: var(--gold-400, #F0D69A);
      }

      @media (max-width: 380px) {
        .da-welcome {
          padding: 22px 16px;
        }

        .da-welcome-title {
          font-size: 26px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  function showMessage(message) {
    const el = document.getElementById("da-auth-message");
    if (el) el.textContent = message;
  }

  function render() {
    let root = document.getElementById("da3mi-auth-root");

    if (!root) {
      root = document.createElement("div");
      root.id = "da3mi-auth-root";
      document.body.appendChild(root);
    }

    if (mode === "welcome") {
      renderWelcome(root);
      return;
    }

    const titles = {
      login: ["مرحباً بعودتك", "سجّل الدخول إلى حسابك في دعمي."],
      register: ["إنشاء حساب جديد", "ابدأ رحلتك مع دعمي."],
      forgot: ["استعادة الحساب", "أدخل بريدك لإرسال رابط الاستعادة."],
      recovery: ["تعيين كلمة مرور جديدة", "اختر كلمة مرور جديدة لحسابك."]
    };

    const [title, subtitle] = titles[mode];

    const emailField = mode !== "recovery"
      ? `<label class="da-auth-field">
          البريد الإلكتروني
          <input id="da-auth-email" type="email"
            autocomplete="email" required
            placeholder="name@example.com">
        </label>`
      : "";

    const passwordField = mode === "login" ||
      mode === "register"
      ? `<label class="da-auth-field">
          كلمة المرور
          <input id="da-auth-password" type="password"
            autocomplete="${mode === "login" ? "current-password" : "new-password"}"
            required minlength="10" placeholder="10 أحرف على الأقل">
        </label>`
      : "";

    const confirmField = mode === "register"
      ? `<label class="da-auth-field">
          تأكيد كلمة المرور
          <input id="da-auth-confirm" type="password"
            autocomplete="new-password" required
            minlength="10" placeholder="أعد كتابة كلمة المرور">
        </label>`
      : "";

    const recoveryField = mode === "recovery"
      ? `<label class="da-auth-field">
          كلمة المرور الجديدة
          <input id="da-auth-new-password" type="password"
            autocomplete="new-password" required
            minlength="10" placeholder="10 أحرف على الأقل">
        </label>`
      : "";

    const buttonLabels = {
      login: "تسجيل الدخول",
      register: "إنشاء الحساب",
      forgot: "إرسال رابط الاستعادة",
      recovery: "حفظ كلمة المرور الجديدة"
    };

    root.innerHTML = `
      <section class="da-auth-card">
        <div class="da-auth-logo">R</div>
        <h2>${title}</h2>
        <p class="da-auth-sub">${subtitle}</p>

        ${emailField}
        ${passwordField}
        ${confirmField}
        ${recoveryField}

        <button id="da-auth-submit" class="da-auth-main">
          ${buttonLabels[mode]}
        </button>

        <div class="da-auth-links">
          ${mode === "login" ? `
            <button class="da-auth-link" id="da-auth-register">
              إنشاء حساب
            </button>
            <button class="da-auth-link" id="da-auth-forgot">
              نسيت كلمة المرور؟
            </button>
          ` : `
            <button class="da-auth-link" id="da-auth-back">
              العودة لتسجيل الدخول
            </button>
          `}
        </div>

        <div id="da-auth-message" class="da-auth-message"></div>

        <div class="da-auth-note">
          دعمي رفيق للتنظيم والدعم العام، وليس بديلاً عن المختصين.
          <br>نحافظ على خصوصية حسابك.
        </div>
      </section>
    `;

    document.getElementById("da-auth-submit")
      .addEventListener("click", submit);

    document.getElementById("da-auth-register")
      ?.addEventListener("click", () => {
        mode = "register";
        render();
      });

    document.getElementById("da-auth-forgot")
      ?.addEventListener("click", () => {
        mode = "forgot";
        render();
      });

    document.getElementById("da-auth-back")
      ?.addEventListener("click", () => {
        mode = "login";
        render();
      });
  }

  function renderWelcome(root) {
    root.innerHTML = `
      <div class="da-welcome">

        <div class="da-welcome-logo">
          <i class="fa-solid fa-seedling"></i>
        </div>

        <h1 class="da-welcome-title">دعمي <span>R</span></h1>

        <p class="da-welcome-sub">
          رفيقك في رحلتك اليومية
          <br>
          تطبيقك الذكي للتنظيم، العادات، والمساعدة اليومية
        </p>

        <div class="da-welcome-robot">

          <div class="da-welcome-robot-icon">🤖</div>

          <div class="da-welcome-chips">

            <span class="da-welcome-chip">
              <i class="fa-solid fa-bullseye"></i>
              تنظيم العادات
            </span>

            <span class="da-welcome-chip">
              <i class="fa-solid fa-list-check"></i>
              إدارة المهام
            </span>

            <span class="da-welcome-chip">
              <i class="fa-regular fa-note-sticky"></i>
              الملاحظات واليوميات
            </span>

            <span class="da-welcome-chip">
              <i class="fa-regular fa-bell"></i>
              التذكيرات والإنجازات
            </span>

            <span class="da-welcome-chip">
              <i class="fa-solid fa-wand-magic-sparkles"></i>
              المساعد الذكي
            </span>

          </div>

        </div>

        <h2 class="da-welcome-greeting">
          <i class="fa-solid fa-star" style="color: var(--gold-400, #F0D69A);"></i>
          مرحباً بك في عالمك الجديد
        </h2>

        <p class="da-welcome-greeting-sub">
          خطوة نحو حياة أكثر تنظيماً وإنتاجية وراحة
        </p>

        <div class="da-welcome-actions">

          <button id="da-welcome-start" class="da-auth-main">
            <i class="fa-solid fa-rocket"></i>
            ابدأ رحلتك الآن
          </button>

          <button id="da-welcome-register" class="da-auth-secondary">
            <i class="fa-solid fa-sparkles"></i>
            إنشاء حساب جديد
          </button>

          <button id="da-welcome-guest" class="da-auth-ghost">
            <i class="fa-solid fa-user-group"></i>
            تصفح كزائر
            <br>
            <small style="opacity:.75;">تسجيل الدخول السريع</small>
          </button>

        </div>

        <p class="da-welcome-footer">
          مساحة آمنة وداعمة لجميع أفراد المجتمع
          <i class="fa-solid fa-heart"></i>
        </p>

      </div>
    `;

    document.getElementById("da-welcome-start")
      .addEventListener("click", () => {
        mode = "register";
        render();
      });

    document.getElementById("da-welcome-register")
      .addEventListener("click", () => {
        mode = "register";
        render();
      });

    document.getElementById("da-welcome-guest")
      .addEventListener("click", () => {
        try {
          localStorage.setItem(GUEST_KEY, "true");
        } catch {}

        const rootEl = document.getElementById("da3mi-auth-root");
        if (rootEl) rootEl.remove();

        const app = document.getElementById("app");
        if (app) app.style.pointerEvents = "";
      });
  }

  async function submit() {
    if (busy) return;

    const email =
      document.getElementById("da-auth-email")?.value.trim();

    const password =
      document.getElementById("da-auth-password")?.value;

    const confirm =
      document.getElementById("da-auth-confirm")?.value;

    const newPassword =
      document.getElementById("da-auth-new-password")?.value;

    if (mode !== "recovery" &&
        mode !== "forgot" &&
        !email) {
      showMessage("يرجى إدخال البريد الإلكتروني.");
      return;
    }

    if (mode === "register") {
      if (!password || password.length < 10) {
        showMessage("كلمة المرور يجب ألا تقل عن 10 أحرف.");
        return;
      }
      if (password !== confirm) {
        showMessage("كلمتا المرور غير متطابقتين.");
        return;
      }
    }

    if (mode === "login" && !password) {
      showMessage("يرجى إدخال كلمة المرور.");
      return;
    }

    if (mode === "recovery" &&
        (!newPassword || newPassword.length < 10)) {
      showMessage("كلمة المرور الجديدة يجب ألا تقل عن 10 أحرف.");
      return;
    }

    busy = true;
    const button = document.getElementById("da-auth-submit");
    button.disabled = true;
    button.textContent = "يرجى الانتظار...";

    try {
      let result;

      if (mode === "register") {
        result = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: redirectUrl()
          }
        });

        if (!result.error && !result.data.session) {
          showMessage("تم إنشاء الطلب. تحقق من بريدك لتأكيد الحساب.");
        }

      } else if (mode === "login") {
        result = await client.auth.signInWithPassword({
          email,
          password
        });

      } else if (mode === "forgot") {
        result = await client.auth.resetPasswordForEmail(
          email,
          { redirectTo: redirectUrl() }
        );

        if (!result.error) {
          showMessage("إذا كان البريد مسجلاً، سيصلك رابط الاستعادة.");
        }

      } else if (mode === "recovery") {
        result = await client.auth.updateUser({
          password: newPassword
        });

        if (!result.error) {
          mode = "login";
          render();
          showMessage("تم تحديث كلمة المرور بنجاح.");
        }
      }

      if (result?.error) {
        showMessage("تعذر إكمال العملية: " + result.error.message);
      }

    } catch (error) {
      showMessage("حدث خطأ في الاتصال. حاول مجدداً.");
    } finally {
      busy = false;
      const currentButton =
        document.getElementById("da-auth-submit");
      if (currentButton) {
        currentButton.disabled = false;
        currentButton.textContent = buttonLabelsForMode();
      }
    }
  }

  function buttonLabelsForMode() {
    return {
      login: "تسجيل الدخول",
      register: "إنشاء الحساب",
      forgot: "إرسال رابط الاستعادة",
      recovery: "حفظ كلمة المرور الجديدة"
    }[mode];
  }

  function setAuthenticated(session) {
    const root = document.getElementById("da3mi-auth-root");
    const app = document.getElementById("app");

    if (session) {
      root?.remove();

      if (app) {
        app.style.pointerEvents = "";
      }

      /*
         لا نُنشئ زر الخروج العائم هنا بعد الآن.
         زر تسجيل الخروج أصبح داخل صفحة «حسابي» في app.js.
      */

    } else {
      render();
    }
  }

  function isGuest() {
    try {
      return localStorage.getItem(GUEST_KEY) === "true";
    } catch {
      return false;
    }
  }

  function clearGuest() {
    try {
      localStorage.removeItem(GUEST_KEY);
    } catch {}
  }

  async function start() {
    addStyles();
    await loadSupabase();

    client = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_KEY,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      }
    );

    window.DA3MI_AUTH = {
      client,
      getUser: async () => {
        const { data, error } = await client.auth.getUser();
        if (error) throw error;
        return data.user;
      },
      getSession: async () => {
        const { data, error } = await client.auth.getSession();
        if (error) throw error;
        return data.session;
      }
    };

    const { data } = await client.auth.getSession();

    if (data.session) {
      /* جلسة موجودة → دخول تلقائي، لا شاشة ترحيب */
      clearGuest();
      setAuthenticated(data.session);
    } else if (isGuest()) {
      /* زائر → ندخل التطبيق مباشرة */
      const root = document.getElementById("da3mi-auth-root");
      if (root) root.remove();

      const app = document.getElementById("app");
      if (app) app.style.pointerEvents = "";
    } else {
      /* لا جلسة ولا زائر → شاشة الترحيب */
      render();
    }

    client.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        mode = "recovery";
        render();
        return;
      }

      if (event === "SIGNED_OUT") {
        clearGuest();
      }

      setAuthenticated(session);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    start().catch(error => {
      console.error("DA3MI Auth:", error);
      const root = document.createElement("div");
      root.id = "da3mi-auth-root";
      root.textContent =
        "تعذر تشغيل المصادقة. تحقق من اتصال الإنترنت وإعدادات التطبيق.";
      document.body.appendChild(root);
    });
  });
})();