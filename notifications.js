/* =========================================================
   DA3MI R — NOTIFICATIONS MODULE
   الإصدار 1.0
   إدارة تفضيلات الإشعارات + Push Notifications
   ========================================================= */

(() => {
  "use strict";

  const PREFS_TABLE = "da3mi_notification_preferences";
  const SUBS_TABLE = "da3mi_push_subscriptions";
  const STYLE_ID = "da3mi-notifications-styles";

  // VAPID Public Key - سيُضاف لاحقاً من Supabase Secrets
  // مؤقتاً: نستخدم مفتاح تجريبي (سيتم استبداله في الدفعة 2)
  const VAPID_PUBLIC_KEY = "BIYpri4-sjxwH5KZtx8sabWpE_IYqPQFKSjwYWov2S4UdHSvs0m-YshxHzq7Qxb8cQ-UIVXakI7pVG1bBVpWQ-Y";

  let context = null;
  let preferences = null;

  const $ = (selector, parent) => parent.querySelector(selector);

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(label, action, className = "notif-button") {
    const node = element("button", className, label);
    node.type = "button";
    node.dataset.notifAction = action;
    return node;
  }

  function toast(message, type = "success") {
    if (typeof window.showToast === "function") {
      window.showToast(message, type);
      return;
    }

    let node = document.querySelector("#app-toast");
    if (!node) {
      node = element("div", "app-toast");
      node.id = "app-toast";
      node.setAttribute("role", "status");
      document.body.appendChild(node);
    }

    node.textContent = message;
    node.dataset.type = type;
    node.classList.add("visible");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => node.classList.remove("visible"), 2600);
  }

  async function getContext() {
    const auth = window.DA3MI_AUTH;
    const client = auth?.client;

    if (!client) {
      throw new Error("تعذر الاتصال بخدمة الحسابات.");
    }

    const { data, error } = await client.auth.getUser();
    if (error) throw error;
    if (!data?.user?.id) {
      throw new Error("سجّلي الدخول أولاً.");
    }

    return { client, user: data.user };
  }

  async function loadPreferences() {
    const { data, error } = await context.client
      .from(PREFS_TABLE)
      .select("*")
      .eq("user_id", context.user.id)
      .single();

    if (error && error.code !== "PGRST116") {
      throw error;
    }

    return data || {
      user_id: context.user.id,
      push_enabled: false,
      task_reminders: true,
      habit_reminders: true,
      planner_reminders: true,
      prayer_reminder_enabled: false,
      prayer_reminder_time: "05:00:00"
    };
  }

  async function savePreferences() {
    const { error } = await context.client
      .from(PREFS_TABLE)
      .upsert(preferences, { onConflict: "user_id" });

    if (error) throw error;
  }

  async function requestNotificationPermission() {
    if (!("Notification" in window)) {
      throw new Error("المتصفح لا يدعم الإشعارات.");
    }

    const permission = await Notification.requestPermission();

    if (permission === "granted") {
      return true;
    } else if (permission === "denied") {
      throw new Error("تم رفض الإذن. يمكنك تفعيله من إعدادات المتصفح.");
    } else {
      throw new Error("لم يتم منح الإذن.");
    }
  }

  async function subscribeToPush() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      throw new Error("المتصفح لا يدعم Push Notifications.");
    }

    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
    });

    const { error } = await context.client
      .from(SUBS_TABLE)
      .upsert({
        user_id: context.user.id,
        endpoint: subscription.endpoint,
        p256dh: arrayBufferToBase64(subscription.getKey("p256dh")),
        auth_key: arrayBufferToBase64(subscription.getKey("auth")),
        expiration_time: subscription.expirationTime
          ? new Date(subscription.expirationTime).toISOString()
          : null
      }, { onConflict: "user_id" });

    if (error) throw error;

    return subscription;
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary);
  }

  function installStyles() {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement("style");
    style.id = STYLE_ID;

    style.textContent = `
      .da3mi-notifications {
        display: grid;
        gap: 18px;
        width: 100%;
        color: var(--text-primary, #F1F6F3);
      }

      .notif-heading {
        color: var(--text-secondary, #A3BFB5);
        line-height: 1.9;
        font-size: .96rem;
      }

      .notif-card {
        display: grid;
        gap: 13px;
        padding: 18px;
        border: 1px solid var(--border, rgba(241,246,243,.09));
        border-radius: 20px;
        background: var(--navy-800, #123836);
        box-shadow: var(--shadow-sm, 0 3px 12px rgba(0,0,0,.22));
      }

      .notif-card h3 {
        margin: 0;
        color: var(--text-primary, #F1F6F3);
        font-size: 1.12rem;
      }

      .notif-toggle {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 12px 0;
        border-bottom: 1px solid var(--border, rgba(241,246,243,.09));
      }

      .notif-toggle:last-child {
        border-bottom: none;
      }

      .notif-toggle-label {
        flex: 1;
        color: var(--text-primary, #F1F6F3);
        font-size: .95rem;
      }

      .notif-toggle-label small {
        display: block;
        margin-top: 4px;
        color: var(--text-secondary, #A3BFB5);
        font-size: .78rem;
      }

      .notif-switch {
        position: relative;
        width: 48px;
        height: 26px;
        flex-shrink: 0;
      }

      .notif-switch input {
        opacity: 0;
        width: 0;
        height: 0;
      }

      .notif-slider {
        position: absolute;
        cursor: pointer;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: var(--navy-700, #1B4744);
        transition: .3s;
        border-radius: 26px;
      }

      .notif-slider:before {
        position: absolute;
        content: "";
        height: 20px;
        width: 20px;
        left: 3px;
        bottom: 3px;
        background: white;
        transition: .3s;
        border-radius: 50%;
      }

      .notif-switch input:checked + .notif-slider {
        background: var(--green-600, #2E9E83);
      }

      .notif-switch input:checked + .notif-slider:before {
        transform: translateX(22px);
      }

      .notif-time-input {
        width: 100%;
        padding: 10px 12px;
        border: 1px solid var(--border, rgba(241,246,243,.12));
        border-radius: 12px;
        background: var(--cream-50, #0E3330);
        color: var(--text-primary, #F1F6F3);
        font: inherit;
        font-size: .95rem;
        outline: none;
      }

      .notif-time-input:focus {
        border-color: var(--green-600, #2E9E83);
      }

      .notif-button {
        width: 100%;
        padding: 13px;
        border: 0;
        border-radius: 12px;
        font: inherit;
        font-size: .95rem;
        font-weight: 700;
        cursor: pointer;
        transition: transform .18s ease;
      }

      .notif-button:active {
        transform: scale(.97);
      }

      .notif-button-primary {
        background: var(--green-600, #2E9E83);
        color: #fff;
      }

      .notif-button-secondary {
        background: var(--navy-700, #1B4744);
        color: var(--text-primary, #F1F6F3);
        border: 1px solid var(--border, rgba(241,246,243,.09));
      }

      .notif-button:disabled {
        opacity: .5;
        cursor: not-allowed;
      }

      .notif-status {
        padding: 11px 14px;
        border-radius: 12px;
        background: var(--green-100, #16403C);
        color: var(--green-700, #8FE3CF);
        font-size: .88rem;
        line-height: 1.7;
        text-align: center;
      }

      .notif-status.error {
        background: #442B2B;
        color: #E5A09A;
      }

      @media (max-width: 380px) {
        .notif-card {
          padding: 14px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  function renderToggle(label, description, key) {
    const row = element("div", "notif-toggle");

    const labelDiv = element("div", "notif-toggle-label");
    labelDiv.appendChild(element("span", "", label));
    if (description) {
      labelDiv.appendChild(element("small", "", description));
    }

    const switchDiv = element("label", "notif-switch");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = preferences[key];
    input.addEventListener("change", (e) => {
      preferences[key] = e.target.checked;
      savePreferences().then(() => {
        toast("تم حفظ الإعدادات.");
      }).catch((err) => {
        toast("تعذر الحفظ: " + err.message, "error");
      });
    });

    const slider = element("span", "notif-slider");
    switchDiv.append(input, slider);

    row.append(labelDiv, switchDiv);
    return row;
  }

  async function mount(root) {
    if (!root || root.dataset.notifMounted === "true") return;
    root.dataset.notifMounted = "true";

    installStyles();

    const shell = element("section", "da3mi-notifications");
    shell.appendChild(
      element(
        "div",
        "notif-heading",
        "تحكمي في أنواع الإشعارات التي تريدين تلقيها، واختاري الأوقات المناسبة لك."
      )
    );

    const statusDiv = element("div", "notif-status", "جارٍ التحميل...");
    shell.appendChild(statusDiv);

    const card = element("div", "notif-card");
    card.appendChild(element("h3", "", "إعدادات الإشعارات"));

    // مفتاح عام
    card.appendChild(
      renderToggle(
        "تفعيل الإشعارات",
        "السماح للتطبيق بإرسال إشعارات",
        "push_enabled"
      )
    );

    // أنواع التذكيرات
    card.appendChild(
      renderToggle(
        "تذكير المهام",
        "تذكير عند اقتراب موعد المهام",
        "task_reminders"
      )
    );

    card.appendChild(
      renderToggle(
        "تذكير العادات",
        "تذكير يومي لإتمام العادات",
        "habit_reminders"
      )
    );

    card.appendChild(
      renderToggle(
        "تذكير المنظم",
        "تذكير بالأنشطة المجدولة",
        "planner_reminders"
      )
    );

    // تذكير الصلاة
    const prayerRow = element("div", "notif-toggle");
    const prayerLabel = element("div", "notif-toggle-label");
    prayerLabel.appendChild(element("span", "", "تذكير «اللهم صلِّ على سيدنا محمد»"));
    prayerLabel.appendChild(element("small", "", "تذكير يومي في الوقت المحدد"));

    const prayerSwitch = element("label", "notif-switch");
    const prayerInput = document.createElement("input");
    prayerInput.type = "checkbox";
    prayerInput.checked = preferences.prayer_reminder_enabled;
    prayerInput.addEventListener("change", async (e) => {
      preferences.prayer_reminder_enabled = e.target.checked;
      try {
        await savePreferences();
        toast("تم حفظ الإعدادات.");
      } catch (err) {
        toast("تعذر الحفظ: " + err.message, "error");
      }
    });

    const prayerSlider = element("span", "notif-slider");
    prayerSwitch.append(prayerInput, prayerSlider);

    prayerRow.append(prayerLabel, prayerSwitch);
    card.appendChild(prayerRow);

    // وقت الصلاة
    if (preferences.prayer_reminder_enabled) {
      const timeRow = element("div", "notif-toggle");
      timeRow.style.flexDirection = "column";
      timeRow.style.alignItems = "stretch";

      const timeLabel = element("label", "notif-toggle-label");
      timeLabel.textContent = "وقت التذكير";

      const timeInput = document.createElement("input");
      timeInput.type = "time";
      timeInput.className = "notif-time-input";
      timeInput.value = preferences.prayer_reminder_time.substring(0, 5);
      timeInput.addEventListener("change", async (e) => {
        preferences.prayer_reminder_time = e.target.value + ":00";
        try {
          await savePreferences();
          toast("تم حفظ الوقت.");
        } catch (err) {
          toast("تعذر الحفظ: " + err.message, "error");
        }
      });

      timeRow.append(timeLabel, timeInput);
      card.appendChild(timeRow);
    }

    // زر تفعيل Push
    const pushButton = button(
      "تفعيل Push Notifications",
      "enable-push",
      "notif-button notif-button-primary"
    );
    pushButton.addEventListener("click", async () => {
      try {
        await requestNotificationPermission();
        await subscribeToPush();
        preferences.push_enabled = true;
        await savePreferences();
        toast("تم تفعيل Push Notifications.");
        statusDiv.textContent = "Push Notifications مفعّلة ✓";
        statusDiv.classList.remove("error");
      } catch (err) {
        toast(err.message, "error");
        statusDiv.textContent = "خطأ: " + err.message;
        statusDiv.classList.add("error");
      }
    });
    card.appendChild(pushButton);

    shell.appendChild(card);
    root.appendChild(shell);

    try {
      context = await getContext();
      preferences = await loadPreferences();
      statusDiv.textContent = preferences.push_enabled
        ? "Push Notifications مفعّلة ✓"
        : "اضغطي على الزر أدناه لتفعيل الإشعارات";
      statusDiv.classList.remove("error");
    } catch (error) {
      console.error("Notifications init:", error);
      statusDiv.textContent = error.message || "تعذر تحميل الإعدادات.";
      statusDiv.classList.add("error");
    }
  }

  window.Da3miNotifications = Object.freeze({ mount });
})();