
(() => {
  "use strict";

  const SUPABASE_URL =
    "https://fknrztfdbmlzcxgpczfq.supabase.co";

  const SUPABASE_KEY =
    "sb_publishable_3Ab8YdRcGfsSt__4ORRq9g__tijh_S6";

  let client;
  let mode = "login";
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
    if (document.getElementById("da3mi-auth-styles")) return;

    const style = document.createElement("style");
    style.id = "da3mi-auth-styles";

    style.textContent = `
      #da3mi-auth-root {
        position: fixed;
        inset: 0;
        z-index: 999999;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 18px;
        background: rgba(8, 18, 35, .96);
        font-family: Tajawal, sans-serif;
        direction: rtl;
        color: #f7f3e9;
      }

      #da3mi-auth-root * { box-sizing: border-box; }

      .da-auth-card {
        width: 100%;
        max-width: 410px;
        padding: 28px 22px;
        border: 1px solid rgba(201,169,105,.28);
        border-radius: 23px;
        background: #101f35;
        box-shadow: 0 22px 65px rgba(0,0,0,.35);
      }

      .da-auth-logo {
        width: 58px;
        height: 58px;
        display: grid;
        place-items: center;
        margin: 0 auto 15px;
        border-radius: 18px;
        background: rgba(201,169,105,.13);
        color: #d7b777;
        font-size: 27px;
        font-weight: 800;
      }

      .da-auth-card h2 {
        margin: 0 0 8px;
        text-align: center;
        font-size: 25px;
      }

      .da-auth-sub {
        margin: 0 0 23px;
        text-align: center;
        color: #b7c1ce;
        font-size: 14px;
        line-height: 1.8;
      }

      .da-auth-field {
        display: block;
        margin-bottom: 14px;
        color: #e8dfcd;
        font-size: 14px;
      }

      .da-auth-field input {
        width: 100%;
        margin-top: 7px;
        padding: 13px 14px;
        border: 1px solid #35445a;
        border-radius: 12px;
        outline: none;
        background: #0b1729;
        color: white;
        font: inherit;
        direction: ltr;
        text-align: left;
      }

      .da-auth-field input:focus {
        border-color: #c9a969;
      }

      .da-auth-main {
        width: 100%;
        padding: 14px;
        border: 0;
        border-radius: 12px;
        background: #c9a969;
        color: #101f35;
        font: inherit;
        font-size: 16px;
        font-weight: 800;
        cursor: pointer;
      }

      .da-auth-main:disabled {
        opacity: .6;
        cursor: wait;
      }

      .da-auth-links {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        margin-top: 17px;
      }

      .da-auth-link {
        border: 0;
        background: none;
        color: #d7b777;
        font: inherit;
        font-size: 13px;
        cursor: pointer;
      }

      .da-auth-message {
        min-height: 22px;
        margin-top: 15px;
        color: #d7b777;
        text-align: center;
        font-size: 13px;
        line-height: 1.7;
      }

      .da-auth-note {
        margin-top: 18px;
        color: #aab6c5;
        text-align: center;
        font-size: 12px;
        line-height: 1.8;
      }

      #da3mi-signout {
        position: fixed;
        z-index: 99998;
        top: 12px;
        left: 12px;
        padding: 9px 13px;
        border: 1px solid rgba(201,169,105,.4);
        border-radius: 20px;
        background: #101f35;
        color: #e8d3a7;
        font: 13px Tajawal, sans-serif;
        cursor: pointer;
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

      let logout = document.getElementById("da3mi-signout");

      if (!logout) {
        logout = document.createElement("button");
        logout.id = "da3mi-signout";
        logout.textContent = "تسجيل الخروج";
        document.body.appendChild(logout);

        logout.addEventListener("click", async () => {
          if (!confirm("هل تريد تسجيل الخروج؟")) return;
          const { error } = await client.auth.signOut();
          if (error) alert("تعذر تسجيل الخروج.");
        });
      }

    } else {
      document.getElementById("da3mi-signout")?.remove();
      render();
    }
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

    render();

    const { data } = await client.auth.getSession();
    setAuthenticated(data.session);

    client.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        mode = "recovery";
        render();
        return;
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
