
/* =========================================================
   DA3MI R — APP ENGINE
   الإصدار 1.1
   محرك تطبيق دعمي R
   JavaScript Vanilla
   ========================================================= */

/* =========================================================
   1. الإعدادات والثوابت
   ========================================================= */

const APP = {
    name: "دعمي R",
    version: "1.1.0",
    storageKey: "DA3MI_R_DATA_V1",
    defaultPage: "home"
};

const PAGE_NAMES = {
    home: "الرئيسية",
    tasks: "مهامي",
    planner: "منظم وقتي",
    habits: "عاداتي",
    journal: "يومياتي",
    wellbeing: "راحتي النفسية",
    achievements: "إنجازاتي",
    reminders: "تذكيراتي",
    notes: "ملاحظاتي",
    assistant: "المساعد الذكي",
    profile: "حسابي",
    notifications: "الإشعارات"
};

const QUOTES = [
    "كل خطوة صغيرة اليوم تصنع فرقاً كبيراً غداً.",
    "لا يشترط أن تنجز كل شيء، المهم ألا تتوقف عن المحاولة.",
    "امنح نفسك الوقت الذي تحتاجه، فالنمو لا يحدث دفعة واحدة.",
    "ابدأ بما تستطيع، ومن حيث أنت.",
    "الاستمرارية الهادئة تصنع نتائج عظيمة.",
    "من حقك أن ترتاح، ومن حقك أن تبدأ من جديد.",
    "اجعل يومك مساحة جديدة لفرصة جميلة."
];

/* =========================================================
   2. أدوات مساعدة
   ========================================================= */

const $ = (selector, parent = document) =>
    parent.querySelector(selector);

const $$ = (selector, parent = document) =>
    [...parent.querySelectorAll(selector)];

function createId() {
    return Date.now().toString(36) +
        Math.random().toString(36).slice(2, 9);
}

function todayKey() {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function formatDate(value = new Date()) {
    const date = value instanceof Date ? value : new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    return new Intl.DateTimeFormat("ar", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    }).format(date);
}

function escapeText(value) {
    return String(value ?? "");
}

function makeElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}

function safeNumber(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
}

function showToast(message, type = "success") {
    let toast = $("#app-toast");

    if (!toast) {
        toast = makeElement("div", "app-toast");
        toast.id = "app-toast";
        toast.setAttribute("role", "status");
        toast.setAttribute("aria-live", "polite");
        document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.dataset.type = type;
    toast.classList.add("visible");

    clearTimeout(showToast.timer);

    showToast.timer = setTimeout(() => {
        toast.classList.remove("visible");
    }, 2600);
}

function createButton(text, action, className = "primary-button") {
    const button = makeElement("button", className, text);

    button.type = "button";
    button.dataset.action = action;

    return button;
}

function createInput(placeholder, type = "text") {
    const input = document.createElement("input");

    input.type = type;
    input.placeholder = placeholder;
    input.className = "app-input";
    input.autocomplete = "off";

    return input;
}

function createTextarea(placeholder) {
    const textarea = document.createElement("textarea");

    textarea.placeholder = placeholder;
    textarea.className = "app-textarea";
    textarea.rows = 4;

    return textarea;
}

function createSectionTitle(title, subtitle = "") {
    const wrapper = makeElement("div", "page-heading");

    wrapper.appendChild(makeElement("h2", "", title));

    if (subtitle) {
        wrapper.appendChild(makeElement("p", "", subtitle));
    }

    return wrapper;
}

function createEmptyState(message, icon = "fa-inbox") {
    const wrapper = makeElement("div", "empty-state");

    const iconElement = makeElement("i", `fa-solid ${icon}`);
    iconElement.setAttribute("aria-hidden", "true");

    wrapper.appendChild(iconElement);
    wrapper.appendChild(makeElement("p", "", message));

    return wrapper;
}

function createCard(className = "content-card") {
    return makeElement("section", className);
}

/* =========================================================
   3. البيانات والتخزين المحلي
   ========================================================= */

function createDefaultData() {
    return {
        profile: {
            name: "مستخدم دعمي",
            createdAt: new Date().toISOString()
        },

        tasks: [],
        habits: [],
        journal: [],
        notes: [],
        reminders: [],
        moodEntries: [],
        achievements: [],

        settings: {
            notifications: false,
            sound: false
        },

        planner: {
            items: []
        }
    };
}

function loadData() {
    try {
        const saved = localStorage.getItem(APP.storageKey);

        if (!saved) {
            return createDefaultData();
        }

        const parsed = JSON.parse(saved);
        const defaults = createDefaultData();

        return {
            ...defaults,
            ...parsed,

            profile: {
                ...defaults.profile,
                ...(parsed.profile || {})
            },

            settings: {
                ...defaults.settings,
                ...(parsed.settings || {})
            },

            planner: {
                ...defaults.planner,
                ...(parsed.planner || {}),
                items: Array.isArray(parsed.planner?.items)
                    ? parsed.planner.items
                    : []
            },

            tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
            habits: Array.isArray(parsed.habits) ? parsed.habits : [],
            journal: Array.isArray(parsed.journal) ? parsed.journal : [],
            notes: Array.isArray(parsed.notes) ? parsed.notes : [],
            reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
            moodEntries: Array.isArray(parsed.moodEntries) ? parsed.moodEntries : [],
            achievements: Array.isArray(parsed.achievements) ? parsed.achievements : []
        };

    } catch (error) {
        console.error("تعذر تحميل البيانات:", error);
        return createDefaultData();
    }
}

let state = loadData();

function saveData() {
    try {
        localStorage.setItem(APP.storageKey, JSON.stringify(state));
        return true;
    } catch (error) {
        console.error("تعذر حفظ البيانات:", error);
        showToast("تعذر حفظ البيانات. تحققي من مساحة التخزين.", "error");
        return false;
    }
}

/* =========================================================
   4. الحالة العامة والتنقل
   ========================================================= */

let currentPage = APP.defaultPage;

const appContainer = $("#app");
const loader = $("#app-loader");

function hideLoader() {
    if (appContainer) {
        appContainer.classList.add("ready");
    }

    if (loader) {
        loader.classList.add("hidden");
    }
}

function setActiveNavigation(page) {
    $$("[data-nav]").forEach(button => {
        const active = button.dataset.nav === page;

        button.classList.toggle("active", active);

        if (active) {
            button.setAttribute("aria-current", "page");
        } else {
            button.removeAttribute("aria-current");
        }
    });
}

function navigate(page) {
    if (!PAGE_NAMES[page]) {
        return;
    }

    currentPage = page;

    if (page === "home") {
        showHome();
    } else {
        showPage(page);
    }

    setActiveNavigation(page);

    window.scrollTo({
        top: 0,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth"
    });
}

function getPageHost() {
    let host = $("#dynamic-page");

    if (!host) {
        host = makeElement("main", "dynamic-page");
        host.id = "dynamic-page";

        if (appContainer) {
            appContainer.appendChild(host);
        } else {
            document.body.appendChild(host);
        }
    }

    return host;
}

function showHome() {
    const host = $("#dynamic-page");

    if (host) {
        host.remove();
    }

    const home = $(".main-content");

    if (home) {
        home.hidden = false;
    }

    updateDashboard();
}

function showPage(page) {
    const home = $(".main-content");

    if (home) {
        home.hidden = true;
    }

    const host = getPageHost();

    host.replaceChildren();

    const pageWrapper = makeElement("div", "page-container");
    pageWrapper.appendChild(createBackButton());

    switch (page) {
        case "tasks":
            renderTasks(pageWrapper);
            break;

        case "planner":
            renderPlanner(pageWrapper);
            break;

        case "habits":
            renderHabits(pageWrapper);
            break;

        case "journal":
            renderJournal(pageWrapper);
            break;

        case "wellbeing":
            renderWellbeing(pageWrapper);
            break;

        case "achievements":
            renderAchievements(pageWrapper);
            break;

        case "reminders":
            renderReminders(pageWrapper);
            break;

        case "notes":
            renderNotes(pageWrapper);
            break;

        case "assistant":
            renderAssistant(pageWrapper);
            break;

        case "profile":
            renderProfile(pageWrapper);
            break;

        case "notifications":
            renderNotifications(pageWrapper);
            break;

        default:
            pageWrapper.appendChild(
                createEmptyState("هذه الصفحة غير متاحة حالياً.")
            );
    }

    host.appendChild(pageWrapper);
}

function createBackButton() {
    const button = makeElement("button", "back-button");

    button.type = "button";
    button.dataset.action = "go-home";
    button.appendChild(makeElement("i", "fa-solid fa-arrow-right"));
    button.appendChild(makeElement("span", "", "الرئيسية"));

    return button;
}

/* =========================================================
   5. لوحة التحكم الرئيسية
   ========================================================= */

function updateDashboard() {
    const totalTasks = state.tasks.length;

    const completedTasks = state.tasks.filter(
        task => task.completed
    ).length;

    const totalHabits = state.habits.length;
    const totalNotes = state.notes.length + state.journal.length;

    const tasksCount = $("#tasks-count");
    const completedCount = $("#completed-count");
    const habitsCount = $("#habits-count");
    const notesCount = $("#notes-count");

    if (tasksCount) tasksCount.textContent = totalTasks;
    if (completedCount) completedCount.textContent = completedTasks;
    if (habitsCount) habitsCount.textContent = totalHabits;
    if (notesCount) notesCount.textContent = totalNotes;

    const percentage = totalTasks
        ? Math.round((completedTasks / totalTasks) * 100)
        : 0;

    const percentageElement = $("#progress-percentage");
    const progressFill = $("#progress-fill");
    const progressMessage = $("#progress-message");

    if (percentageElement) {
        percentageElement.textContent = `${percentage}%`;
    }

    if (progressFill) {
        progressFill.style.width = `${percentage}%`;
    }

    if (progressMessage) {
        progressMessage.textContent =
            percentage === 100
                ? "أحسنت! أنجزت جميع مهامك."
                : percentage >= 50
                    ? "تقدم جميل، تابعي بهذا الإيقاع."
                    : "كل إنجاز يبدأ بخطوة صغيرة.";
    }

    const quoteElement = $("#daily-quote");

    if (quoteElement) {
        const index = new Date().getDate() % QUOTES.length;
        quoteElement.textContent = QUOTES[index];
    }

    const welcomeDate = $(".welcome-date");

    if (welcomeDate) {
        welcomeDate.textContent = formatDate();
    }
}

/* =========================================================
   6. المهام
   ========================================================= */

function renderTasks(root) {
    root.appendChild(
        createSectionTitle(
            "مهامي",
            "رتّبي أولوياتك وتابعي إنجازاتك خطوة بخطوة."
        )
    );

    const form = createCard();
    form.appendChild(makeElement("h3", "", "إضافة مهمة جديدة"));

    const input = createInput("ما المهمة التي تريدين إنجازها؟");

    const priority = document.createElement("select");
    priority.className = "app-input";

    [
        ["normal", "عادية"],
        ["important", "مهمة"],
        ["urgent", "عاجلة"]
    ].forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        priority.appendChild(option);
    });

    const addButton = createButton("إضافة المهمة", "add-task");

    form.append(input, priority, addButton);
    root.appendChild(form);

    const list = createCard();
    list.appendChild(makeElement("h3", "", "قائمة المهام"));

    const tasks = [...state.tasks].sort(
        (a, b) => Number(a.completed) - Number(b.completed)
    );

    if (!tasks.length) {
        list.appendChild(
            createEmptyState("لا توجد مهام بعد. ابدئي بإضافة أول مهمة!", "fa-list-check")
        );
    }

    tasks.forEach(task => {
        const item = makeElement(
            "article",
            `task-item ${task.completed ? "completed" : ""}`
        );

        const content = makeElement("div", "task-content");
        content.append(
            makeElement("h4", "", task.title),
            makeElement("p", "", `الأولوية: ${priorityName(task.priority)}`)
        );

        const actions = makeElement("div", "task-actions");

        const complete = createButton(
            task.completed ? "إلغاء الإنجاز" : "تم الإنجاز",
            "toggle-task",
            "secondary-button"
        );

        complete.dataset.id = task.id;

        const remove = createButton("حذف", "delete-task", "danger-button");
        remove.dataset.id = task.id;

        actions.append(complete, remove);
        item.append(content, actions);
        list.appendChild(item);
    });

    root.appendChild(list);

    addButton.addEventListener("click", () => {
        const title = input.value.trim();

        if (!title) {
            showToast("اكتبي اسم المهمة أولاً.", "error");
            input.focus();
            return;
        }

        state.tasks.push({
            id: createId(),
            title,
            priority: priority.value,
            completed: false,
            createdAt: new Date().toISOString()
        });

        if (!saveData()) return;

        updateDashboard();
        showPage("tasks");
        showToast("تمت إضافة المهمة بنجاح.");
    });
}

function priorityName(priority) {
    return {
        normal: "عادية",
        important: "مهمة",
        urgent: "عاجلة"
    }[priority] || "عادية";
}

function toggleTask(id) {
    const task = state.tasks.find(item => item.id === id);
    if (!task) return;

    task.completed = !task.completed;

    if (task.completed) {
        checkAchievements();
    }

    saveData();
    updateDashboard();
    showPage("tasks");
}

function deleteTask(id) {
    state.tasks = state.tasks.filter(item => item.id !== id);

    saveData();
    updateDashboard();
    showPage("tasks");
    showToast("تم حذف المهمة.");
}

/* =========================================================
   7. العادات
   ========================================================= */

function renderHabits(root) {
    root.appendChild(
        createSectionTitle(
            "عاداتي",
            "العادات الصغيرة تصنع فرقاً مع الوقت."
        )
    );

    const form = createCard();
    form.appendChild(makeElement("h3", "", "إضافة عادة"));

    const input = createInput("مثلاً: القراءة، المشي، التعلم...");
    const addButton = createButton("إضافة عادة", "add-habit");

    form.append(input, addButton);
    root.appendChild(form);

    const list = createCard();
    list.appendChild(makeElement("h3", "", "عاداتي اليومية"));

    if (!state.habits.length) {
        list.appendChild(createEmptyState("لم تضيفي عادات بعد.", "fa-seedling"));
    }

    state.habits.forEach(habit => {
        const item = makeElement("article", "habit-item");
        const title = makeElement("h4", "", habit.title);

        const completedDates = Array.isArray(habit.completedDates)
            ? habit.completedDates
            : [];

        const completedToday = completedDates.includes(todayKey());

        const toggle = createButton(
            completedToday ? "تم اليوم ✓" : "إنجاز اليوم",
            "toggle-habit",
            completedToday ? "secondary-button" : "primary-button"
        );

        toggle.dataset.id = habit.id;

        const remove = createButton("حذف", "delete-habit", "danger-button");
        remove.dataset.id = habit.id;

        item.append(title, toggle, remove);
        list.appendChild(item);
    });

    root.appendChild(list);

    addButton.addEventListener("click", () => {
        const title = input.value.trim();

        if (!title) {
            showToast("اكتبي اسم العادة.", "error");
            return;
        }

        state.habits.push({
            id: createId(),
            title,
            completedDates: [],
            createdAt: new Date().toISOString()
        });

        if (!saveData()) return;

        updateDashboard();
        showPage("habits");
        showToast("تمت إضافة العادة.");
    });
}

function toggleHabit(id) {
    const habit = state.habits.find(item => item.id === id);
    if (!habit) return;

    if (!Array.isArray(habit.completedDates)) {
        habit.completedDates = [];
    }

    const today = todayKey();
    const index = habit.completedDates.indexOf(today);

    if (index >= 0) {
        habit.completedDates.splice(index, 1);
    } else {
        habit.completedDates.push(today);
    }

    saveData();
    showPage("habits");
    showToast("تم تحديث العادة.");
}

function deleteHabit(id) {
    state.habits = state.habits.filter(item => item.id !== id);

    saveData();
    updateDashboard();
    showPage("habits");
}

/* =========================================================
   8. اليوميات
   ========================================================= */

function renderJournal(root) {
    root.appendChild(
        createSectionTitle(
            "يومياتي",
            "مساحة خاصة لتدوين أفكارك وأحداث يومك."
        )
    );

    const form = createCard();
    const title = createInput("عنوان اليوم...");
    const content = createTextarea("اكتبي ما ترغبين بتذكره من هذا اليوم...");
    const saveButton = createButton("حفظ اليوميات", "save-journal");

    form.append(
        makeElement("h3", "", "تدوينة جديدة"),
        title,
        content,
        saveButton
    );

    root.appendChild(form);

    const list = createCard();
    list.appendChild(makeElement("h3", "", "تدويناتي السابقة"));

    const entries = [...state.journal].reverse();

    if (!entries.length) {
        list.appendChild(createEmptyState("لم تكتبي أي تدوينة بعد.", "fa-book-open"));
    }

    entries.forEach(entry => {
        const item = makeElement("article", "journal-entry");

        item.appendChild(makeElement("h4", "", entry.title));
        item.appendChild(makeElement("small", "", formatDate(entry.createdAt)));

        const paragraph = makeElement("p", "", entry.content);
        paragraph.style.whiteSpace = "pre-wrap";
        item.appendChild(paragraph);

        const remove = createButton("حذف التدوينة", "delete-journal", "danger-button");
        remove.dataset.id = entry.id;

        item.appendChild(remove);
        list.appendChild(item);
    });

    root.appendChild(list);

    saveButton.addEventListener("click", () => {
        const entryTitle = title.value.trim();
        const entryContent = content.value.trim();

        if (!entryTitle || !entryContent) {
            showToast("أضيفي عنواناً ومحتوى للتدوينة.", "error");
            return;
        }

        state.journal.push({
            id: createId(),
            title: entryTitle,
            content: entryContent,
            createdAt: new Date().toISOString()
        });

        if (!saveData()) return;

        updateDashboard();
        showPage("journal");
        showToast("تم حفظ يومياتك.");
    });
}

function deleteJournal(id) {
    state.journal = state.journal.filter(item => item.id !== id);

    saveData();
    updateDashboard();
    showPage("journal");
}

/* =========================================================
   9. الملاحظات
   ========================================================= */

function renderNotes(root) {
    root.appendChild(
        createSectionTitle(
            "ملاحظاتي",
            "احتفظي بالأفكار والمعلومات المهمة في مكان واحد."
        )
    );

    const form = createCard();
    const title = createInput("عنوان الملاحظة");
    const content = createTextarea("اكتبي ملاحظتك هنا...");
    const saveButton = createButton("حفظ الملاحظة", "save-note");

    form.append(
        makeElement("h3", "", "ملاحظة جديدة"),
        title,
        content,
        saveButton
    );

    root.appendChild(form);

    const list = createCard();
    list.appendChild(makeElement("h3", "", "الملاحظات المحفوظة"));

    if (!state.notes.length) {
        list.appendChild(createEmptyState("لا توجد ملاحظات محفوظة.", "fa-note-sticky"));
    }

    [...state.notes].reverse().forEach(note => {
        const item = makeElement("article", "note-item");

        item.appendChild(makeElement("h4", "", note.title));

        const paragraph = makeElement("p", "", note.content);
        paragraph.style.whiteSpace = "pre-wrap";
        item.appendChild(paragraph);

        item.appendChild(makeElement("small", "", formatDate(note.createdAt)));

        const remove = createButton("حذف", "delete-note", "danger-button");
        remove.dataset.id = note.id;

        item.appendChild(remove);
        list.appendChild(item);
    });

    root.appendChild(list);

    saveButton.addEventListener("click", () => {
        const noteTitle = title.value.trim();
        const noteContent = content.value.trim();

        if (!noteTitle || !noteContent) {
            showToast("أكملي عنوان الملاحظة ومحتواها.", "error");
            return;
        }

        state.notes.push({
            id: createId(),
            title: noteTitle,
            content: noteContent,
            createdAt: new Date().toISOString()
        });

        if (!saveData()) return;

        updateDashboard();
        showPage("notes");
        showToast("تم حفظ الملاحظة.");
    });
}

function deleteNote(id) {
    state.notes = state.notes.filter(item => item.id !== id);

    saveData();
    updateDashboard();
    showPage("notes");
}

/* =========================================================
   10. منظم الوقت
   ========================================================= */

function renderPlanner(root) {
    root.appendChild(
        createSectionTitle(
            "منظم وقتي",
            "قسّمي يومك إلى خطوات واضحة وقابلة للتنفيذ."
        )
    );

    const form = createCard();
    const title = createInput("ما النشاط الذي تخططين له؟");
    const time = createInput("وقت النشاط", "time");
    const addButton = createButton("إضافة إلى الجدول", "add-planner");

    form.append(
        makeElement("h3", "", "إضافة نشاط"),
        title,
        time,
        addButton
    );

    root.appendChild(form);

    const list = createCard();
    list.appendChild(makeElement("h3", "", "جدول اليوم"));

    const items = state.planner.items
        .filter(item => item.date === todayKey())
        .sort((a, b) => String(a.time).localeCompare(String(b.time)));

    if (!items.length) {
        list.appendChild(createEmptyState("لم تضيفي أنشطة لهذا اليوم.", "fa-calendar-day"));
    }

    items.forEach(item => {
        const row = makeElement("article", "planner-item");

        row.appendChild(makeElement("strong", "", item.time));
        row.appendChild(makeElement("span", "", item.title));

        const remove = createButton("حذف", "delete-planner", "danger-button");
        remove.dataset.id = item.id;

        row.appendChild(remove);
        list.appendChild(row);
    });

    root.appendChild(list);

    addButton.addEventListener("click", () => {
        const activity = title.value.trim();

        if (!activity || !time.value) {
            showToast("أدخلي النشاط والوقت.", "error");
            return;
        }

        state.planner.items.push({
            id: createId(),
            title: activity,
            time: time.value,
            date: todayKey()
        });

        if (!saveData()) return;

        showPage("planner");
        showToast("تمت إضافة النشاط.");
    });
}

function deletePlanner(id) {
    state.planner.items = state.planner.items.filter(
        item => item.id !== id
    );

    saveData();
    showPage("planner");
}

/* =========================================================
   11. الراحة النفسية
   ========================================================= */

const MOODS = [
    { value: "great", label: "رائع", icon: "fa-face-smile-beam" },
    { value: "good", label: "جيد", icon: "fa-face-smile" },
    { value: "okay", label: "عادي", icon: "fa-face-meh" },
    { value: "tired", label: "متعب", icon: "fa-face-frown" },
    { value: "sad", label: "حزين", icon: "fa-face-sad-tear" }
];

function renderWellbeing(root) {
    root.appendChild(
        createSectionTitle(
            "راحتي النفسية",
            "مساحة هادئة لملاحظة مشاعرك والاهتمام بنفسك."
        )
    );

    const card = createCard();

    card.appendChild(makeElement("h3", "", "كيف تشعرين اليوم؟"));
    card.appendChild(
        makeElement("p", "", "اختاري الوصف الأقرب إلى شعورك الآن، دون أحكام.")
    );

    const moodContainer = makeElement("div", "mood-options");
    let selectedMood = "";

    MOODS.forEach(mood => {
        const button = makeElement("button", "mood-button");
        button.type = "button";
        button.dataset.mood = mood.value;

        button.appendChild(makeElement("i", `fa-solid ${mood.icon}`));
        button.appendChild(makeElement("span", "", mood.label));

        button.addEventListener("click", () => {
            selectedMood = mood.value;

            $$(".mood-button", moodContainer).forEach(item => {
                item.classList.toggle(
                    "selected",
                    item.dataset.mood === selectedMood
                );
            });
        });

        moodContainer.appendChild(button);
    });

    card.appendChild(moodContainer);

    const reflection = createTextarea(
        "هل تريدين كتابة شيء عن شعورك؟ يمكنك ترك هذا الحقل فارغاً."
    );

    card.appendChild(reflection);

    const saveButton = createButton("حفظ تسجيل اليوم", "save-mood");
    card.appendChild(saveButton);

    saveButton.addEventListener("click", () => {
        if (!selectedMood) {
            showToast("اختاري وصفاً لشعورك أولاً.", "error");
            return;
        }

        state.moodEntries.push({
            id: createId(),
            mood: selectedMood,
            reflection: reflection.value.trim(),
            date: todayKey(),
            createdAt: new Date().toISOString()
        });

        if (!saveData()) return;

        showPage("wellbeing");
        showToast("تم حفظ تسجيلك.");
    });

    root.appendChild(card);

    const tips = createCard();
    tips.appendChild(makeElement("h3", "", "مساحات صغيرة للاهتمام بنفسك"));

    [
        "خذي استراحة قصيرة عندما تحتاجين إليها.",
        "تحدثي مع شخص تثقين به عندما ترغبين بالمشاركة.",
        "امنحي نفسك وقتاً للراحة والنوم الكافي.",
        "لا تضغطي على نفسك لإنجاز كل شيء دفعة واحدة."
    ].forEach(tip => {
        tips.appendChild(makeElement("p", "wellbeing-tip", tip));
    });

    tips.appendChild(
        makeElement(
            "small",
            "",
            "هذه المساحة للتأمل والدعم العام، وليست تشخيصاً أو علاجاً نفسياً."
        )
    );

    root.appendChild(tips);

    const history = createCard();
    history.appendChild(makeElement("h3", "", "تسجيلاتي السابقة"));

    if (!state.moodEntries.length) {
        history.appendChild(createEmptyState("ستظهر تسجيلاتك هنا.", "fa-heart"));
    }

    [...state.moodEntries].reverse().slice(0, 10).forEach(entry => {
        const mood = MOODS.find(item => item.value === entry.mood);
        const item = makeElement("article", "mood-history-item");

        item.appendChild(
            makeElement(
                "strong",
                "",
                `${mood ? mood.label : "تسجيل"} • ${entry.date}`
            )
        );

        if (entry.reflection) {
            item.appendChild(makeElement("p", "", entry.reflection));
        }

        history.appendChild(item);
    });

    root.appendChild(history);
}

/* =========================================================
   12. الإنجازات
   ========================================================= */

function checkAchievements() {
    const completed = state.tasks.filter(task => task.completed).length;

    const definitions = [
        {
            id: "first-task",
            title: "البداية الجميلة",
            description: "أكملت أول مهمة."
        },
        {
            id: "five-tasks",
            title: "خطوات ثابتة",
            description: "أكملت خمس مهام."
        },
        {
            id: "ten-tasks",
            title: "إنجاز مميز",
            description: "أكملت عشر مهام."
        }
    ];

    definitions.forEach(item => {
        let eligible = false;

        if (item.id === "first-task") eligible = completed >= 1;
        if (item.id === "five-tasks") eligible = completed >= 5;
        if (item.id === "ten-tasks") eligible = completed >= 10;

        const exists = state.achievements.some(
            achievement => achievement.id === item.id
        );

        if (eligible && !exists) {
            state.achievements.push({
                ...item,
                unlockedAt: new Date().toISOString()
            });

            showToast(`إنجاز جديد: ${item.title} 🏆`);
        }
    });
}

function renderAchievements(root) {
    checkAchievements();

    root.appendChild(
        createSectionTitle(
            "إنجازاتي",
            "كل إنجاز يستحق أن تحتفلي به."
        )
    );

    const card = createCard();
    card.appendChild(makeElement("h3", "", "الشارات التي حصلتِ عليها"));

    if (!state.achievements.length) {
        card.appendChild(
            createEmptyState(
                "إنجازك الأول ينتظرك. ابدئي بمهمة صغيرة!",
                "fa-trophy"
            )
        );
    }

    state.achievements.forEach(achievement => {
        const item = makeElement("article", "achievement-item");

        item.appendChild(makeElement("i", "fa-solid fa-trophy"));
        item.appendChild(makeElement("h4", "", achievement.title));
        item.appendChild(makeElement("p", "", achievement.description));

        card.appendChild(item);
    });

    root.appendChild(card);
}

/* =========================================================
   13. التذكيرات
   ========================================================= */

function renderReminders(root) {
    root.appendChild(
        createSectionTitle(
            "تذكيراتي",
            "أنشئي تذكيرات تساعدك على متابعة ما تريدين."
        )
    );

    const form = createCard();

    const title = createInput("موضوع التذكير");
    const date = createInput("التاريخ", "date");
    const time = createInput("الوقت", "time");
    const addButton = createButton("إضافة تذكير", "add-reminder");

    form.append(
        makeElement("h3", "", "تذكير جديد"),
        title,
        date,
        time,
        addButton
    );

    root.appendChild(form);

    const list = createCard();
    list.appendChild(makeElement("h3", "", "التذكيرات"));

    const reminders = [...state.reminders].sort((a, b) => {
        const first = `${a.date} ${a.time}`;
        const second = `${b.date} ${b.time}`;
        return first.localeCompare(second);
    });

    if (!reminders.length) {
        list.appendChild(createEmptyState("لا توجد تذكيرات حالياً.", "fa-bell"));
    }

    reminders.forEach(reminder => {
        const item = makeElement("article", "reminder-item");

        item.appendChild(makeElement("h4", "", reminder.title));
        item.appendChild(
            makeElement("p", "", `${reminder.date} • ${reminder.time}`)
        );

        const remove = createButton("حذف", "delete-reminder", "danger-button");
        remove.dataset.id = reminder.id;

        item.appendChild(remove);
        list.appendChild(item);
    });

    root.appendChild(list);

    addButton.addEventListener("click", () => {
        const reminderTitle = title.value.trim();

        if (!reminderTitle || !date.value || !time.value) {
            showToast("أكملي بيانات التذكير.", "error");
            return;
        }

        state.reminders.push({
            id: createId(),
            title: reminderTitle,
            date: date.value,
            time: time.value,
            notified: false
        });

        if (!saveData()) return;

        showPage("reminders");
        showToast("تم حفظ التذكير.");
    });
}

function deleteReminder(id) {
    state.reminders = state.reminders.filter(item => item.id !== id);

    saveData();
    showPage("reminders");
}

/* =========================================================
   14. المساعد الذكي
   ========================================================= */

function renderAssistant(root) {
    root.appendChild(
        createSectionTitle(
            "المساعد الذكي",
            "مساحة المحادثة المخصصة لمساعدتك وتنظيم أفكارك."
        )
    );

    if (
        !window.Da3miAssistant ||
        typeof window.Da3miAssistant.mount !== "function"
    ) {
        const card = createCard();
        const status = makeElement("div", "assistant-status");

        status.appendChild(makeElement("i", "fa-solid fa-circle-info"));

        status.appendChild(
            makeElement(
                "p",
                "",
                "تعذر تحميل وحدة المساعد. تأكدي من وجود ملف ai-assistant.js وتحميله بشكل صحيح."
            )
        );

        card.appendChild(status);
        root.appendChild(card);

        console.error("Da3miAssistant is unavailable.");
        return;
    }

    try {
        if (typeof window.Da3miAssistant.initialize === "function") {
            window.Da3miAssistant.initialize();
        }

        window.Da3miAssistant.mount(root);

    } catch (error) {
        console.error("Assistant mount error:", error);

        const card = createCard();
        card.appendChild(
            makeElement(
                "p",
                "assistant-status",
                "حدث خطأ أثناء تشغيل المساعد. راجعي وحدة المساعد."
            )
        );

        root.appendChild(card);
    }
}

/* =========================================================
   15. الملف الشخصي
   ========================================================= */

function renderProfile(root) {
    root.appendChild(
        createSectionTitle(
            "حسابي",
            "إعداداتك وبيانات تطبيق دعمي R."
        )
    );

    const card = createCard();
    card.appendChild(makeElement("h3", "", "الملف الشخصي"));

    const nameInput = createInput("اسمك");
    nameInput.value = state.profile.name || "";

    const saveName = createButton("حفظ الاسم", "save-profile");

    card.append(nameInput, saveName);
    root.appendChild(card);

    saveName.addEventListener("click", () => {
        const name = nameInput.value.trim();

        if (!name) {
            showToast("أدخلي اسماً صحيحاً.", "error");
            return;
        }

        state.profile.name = name;

        if (saveData()) {
            showToast("تم حفظ الاسم.");
        }
    });

    const info = createCard();
    info.appendChild(makeElement("h3", "", "حول التطبيق"));
    info.appendChild(makeElement("p", "", "دعمي R"));
    info.appendChild(
        makeElement(
            "p",
            "",
            "رفيقك لتنظيم الحياة والإنجاز والدعم العام."
        )
    );
    info.appendChild(makeElement("small", "", `الإصدار ${APP.version}`));

    root.appendChild(info);

    const storageCard = createCard();
    storageCard.appendChild(makeElement("h3", "", "البيانات"));

    storageCard.appendChild(
        makeElement(
            "p",
            "",
            "تُحفظ بياناتك حالياً داخل مساحة التخزين المحلية لهذا المتصفح."
        )
    );

    const exportButton = createButton(
        "تصدير نسخة احتياطية",
        "export-data",
        "secondary-button"
    );

    const importButton = createButton(
        "استيراد نسخة احتياطية",
        "import-data",
        "secondary-button"
    );

    const importInput = createInput("اختيار ملف النسخة الاحتياطية", "file");
    importInput.accept = "application/json";
    importInput.id = "backup-file";

    storageCard.append(exportButton, importInput, importButton);
    root.appendChild(storageCard);

    const resetButton = createButton(
        "إعادة ضبط بيانات التطبيق",
        "reset-data",
        "danger-button"
    );

    root.appendChild(resetButton);
}

/* =========================================================
   16. الإشعارات
   ========================================================= */

function renderNotifications(root) {
    root.appendChild(
        createSectionTitle(
            "الإشعارات",
            "إعدادات التنبيهات داخل التطبيق."
        )
    );

    const card = createCard();
    card.appendChild(makeElement("h3", "", "إشعارات المتصفح"));

    card.appendChild(
        makeElement(
            "p",
            "",
            "يمكن للمتصفح إظهار بعض الإشعارات عندما يكون التطبيق مفتوحاً أو عندما يسمح النظام بذلك. لا يضمن هذا التنبيهات أثناء إغلاق التطبيق."
        )
    );

    const permissionButton = createButton(
        "طلب إذن الإشعارات",
        "request-notifications"
    );

    card.appendChild(permissionButton);

    card.appendChild(
        makeElement(
            "p",
            "notification-permission-status",
            getNotificationStatus()
        )
    );

    root.appendChild(card);
}

function getNotificationStatus() {
    if (!("Notification" in window)) {
        return "هذا المتصفح لا يدعم إشعارات المتصفح.";
    }

    return `حالة الإذن: ${Notification.permission}`;
}

async function requestNotifications() {
    if (!("Notification" in window)) {
        showToast("الإشعارات غير مدعومة في هذا المتصفح.", "error");
        return;
    }

    try {
        const permission = await Notification.requestPermission();

        showToast(
            permission === "granted"
                ? "تم السماح بالإشعارات."
                : "لم يتم السماح بالإشعارات.",
            permission === "granted" ? "success" : "error"
        );

        if (currentPage === "notifications") {
            showPage("notifications");
        }

    } catch (error) {
        console.error(error);
        showToast("تعذر طلب الإذن.", "error");
    }
}

/* =========================================================
   17. التصدير والاستيراد
   ========================================================= */

function exportData() {
    const backup = {
        application: APP.name,
        version: APP.version,
        exportedAt: new Date().toISOString(),
        data: state
    };

    const blob = new Blob(
        [JSON.stringify(backup, null, 2)],
        { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `DA3MI-R-backup-${todayKey()}.json`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

    showToast("تم تجهيز النسخة الاحتياطية.");
}

function importData(file) {
    if (!file) {
        showToast("اختاري ملف النسخة الاحتياطية أولاً.", "error");
        return;
    }

    const reader = new FileReader();

    reader.onload = () => {
        try {
            const backup = JSON.parse(reader.result);

            if (
                !backup ||
                !backup.data ||
                !Array.isArray(backup.data.tasks) ||
                !Array.isArray(backup.data.habits)
            ) {
                throw new Error("ملف النسخة الاحتياطية غير صالح.");
            }

            const imported = backup.data;

            if (!confirm("سيتم استبدال البيانات الحالية بالنسخة المستوردة. هل تريدين المتابعة؟")) {
                return;
            }

            const defaults = createDefaultData();

            state = {
                ...defaults,
                ...imported,

                profile: {
                    ...defaults.profile,
                    ...(imported.profile || {})
                },

                settings: {
                    ...defaults.settings,
                    ...(imported.settings || {})
                },

                planner: {
                    ...defaults.planner,
                    ...(imported.planner || {}),
                    items: Array.isArray(imported.planner?.items)
                        ? imported.planner.items
                        : []
                },

                tasks: Array.isArray(imported.tasks) ? imported.tasks : [],
                habits: Array.isArray(imported.habits) ? imported.habits : [],
                journal: Array.isArray(imported.journal) ? imported.journal : [],
                notes: Array.isArray(imported.notes) ? imported.notes : [],
                reminders: Array.isArray(imported.reminders) ? imported.reminders : [],
                moodEntries: Array.isArray(imported.moodEntries) ? imported.moodEntries : [],
                achievements: Array.isArray(imported.achievements) ? imported.achievements : []
            };

            if (!saveData()) return;

            showToast("تم استيراد البيانات.");
            navigate("home");

        } catch (error) {
            console.error(error);
            showToast("تعذر قراءة ملف النسخة الاحتياطية.", "error");
        }
    };

    reader.onerror = () => {
        showToast("تعذرت قراءة الملف.", "error");
    };

    reader.readAsText(file);
}

/* =========================================================
   18. إعادة الضبط
   ========================================================= */

function resetData() {
    const accepted = confirm(
        "هل أنت متأكدة؟ سيتم حذف المهام والملاحظات والعادات والتسجيلات المحفوظة من هذا المتصفح."
    );

    if (!accepted) return;

    const previousState = state;
    state = createDefaultData();

    if (!saveData()) {
        state = previousState;
        return;
    }

    showToast("تمت إعادة ضبط البيانات.");
    navigate("home");
}

/* =========================================================
   19. معالج الأحداث العام
   ========================================================= */

document.addEventListener("click", event => {
    const target = event.target;

    if (!(target instanceof Element)) return;

    const navButton = target.closest("[data-nav]");

    if (navButton) {
        navigate(navButton.dataset.nav);
        return;
    }

    const pageButton = target.closest("[data-page]");

    if (pageButton) {
        navigate(pageButton.dataset.page);
        return;
    }

    const actionButton = target.closest("[data-action]");

    if (!actionButton) return;

    const action = actionButton.dataset.action;
    const id = actionButton.dataset.id;

    switch (action) {
        case "go-home":
            navigate("home");
            break;

        case "toggle-task":
            toggleTask(id);
            break;

        case "delete-task":
            deleteTask(id);
            break;

        case "toggle-habit":
            toggleHabit(id);
            break;

        case "delete-habit":
            deleteHabit(id);
            break;

        case "delete-journal":
            deleteJournal(id);
            break;

        case "delete-note":
            deleteNote(id);
            break;

        case "delete-planner":
            deletePlanner(id);
            break;

        case "delete-reminder":
            deleteReminder(id);
            break;

        case "export-data":
            exportData();
            break;

        case "import-data":
            importData($("#backup-file")?.files?.[0]);
            break;

        case "reset-data":
            resetData();
            break;

        case "request-notifications":
            requestNotifications();
            break;
    }
});

/* =========================================================
   20. أزرار الواجهة الرئيسية
   ========================================================= */

function connectHomeButtons() {
    const aiButton = $("#open-ai-button");

    if (aiButton) {
        aiButton.addEventListener("click", () => {
            navigate("assistant");
        });
    }

    const notificationButton = $("#notifications-button");

    if (notificationButton) {
        notificationButton.addEventListener("click", () => {
            navigate("notifications");
        });
    }

    const profileButton = $("#profile-button");

    if (profileButton) {
        profileButton.addEventListener("click", () => {
            navigate("profile");
        });
    }
}

/* =========================================================
   21. تنسيق مساعد للصفحات الديناميكية
   ========================================================= */

function installDynamicStyles() {
    if ($("#dynamic-app-styles")) return;

    const style = document.createElement("style");
    style.id = "dynamic-app-styles";

    style.textContent = `
        .dynamic-page {
            width: 100%;
            padding: 18px 16px 110px;
            animation: da3miPageIn .25s ease;
        }

        .page-container {
            width: 100%;
            max-width: 850px;
            margin: 0 auto;
            display: grid;
            gap: 18px;
        }

        .page-heading h2 {
            margin: 10px 0 6px;
            font-size: 1.65rem;
            color: var(--text-primary, #172b3b);
        }

        .page-heading p {
            margin: 0;
            color: var(--text-secondary, #777);
            line-height: 1.8;
        }

        .content-card {
            background: var(--white, #fff);
            border: 1px solid var(--border-color, #e8e8e8);
            border-radius: 20px;
            padding: 18px;
            box-shadow: var(--shadow-sm, 0 5px 18px #00000008);
            display: grid;
            gap: 13px;
        }

        .content-card h3 {
            margin: 0;
            font-size: 1.12rem;
            color: var(--text-primary, #172b3b);
        }

        .content-card p {
            line-height: 1.8;
            color: var(--text-secondary, #666);
        }

        .back-button {
            justify-self: start;
            display: flex;
            align-items: center;
            gap: 9px;
            padding: 10px 15px;
            border: 0;
            border-radius: 12px;
            background: var(--green-100, #e8f4ec);
            color: var(--green-700, #267347);
            font: inherit;
            cursor: pointer;
        }

        .app-input,
        .app-textarea {
            width: 100%;
            min-width: 0;
            padding: 13px 14px;
            border: 1px solid var(--border-color, #ddd);
            border-radius: 12px;
            background: var(--cream-50, #fff);
            color: var(--text-primary, #172b3b);
            font: inherit;
            outline: none;
            user-select: text;
            -webkit-user-select: text;
        }

        .app-input:focus,
        .app-textarea:focus {
            border-color: var(--green-600, #3c9560);
            box-shadow: 0 0 0 3px #3c956020;
        }

        .app-textarea {
            resize: vertical;
            min-height: 105px;
        }

        .primary-button,
        .secondary-button,
        .danger-button {
            border: 0;
            border-radius: 12px;
            padding: 11px 15px;
            font: inherit;
            cursor: pointer;
            transition: transform .2s ease, opacity .2s ease;
        }

        .primary-button {
            background: var(--green-600, #368957);
            color: #fff;
        }

        .secondary-button {
            background: var(--navy-800, #23394e);
            color: #fff;
        }

        .danger-button {
            background: #fff0ef;
            color: #b63d36;
        }

        .primary-button:active,
        .secondary-button:active,
        .danger-button:active {
            transform: scale(.97);
        }

        .task-item,
        .habit-item,
        .journal-entry,
        .note-item,
        .planner-item,
        .reminder-item,
        .achievement-item,
        .mood-history-item {
            padding: 14px;
            border: 1px solid var(--border-color, #eee);
            border-radius: 14px;
            display: grid;
            gap: 10px;
            background: var(--white, #fff);
        }

        .task-item h4,
        .journal-entry h4,
        .note-item h4,
        .reminder-item h4,
        .habit-item h4 {
            margin: 0;
            color: var(--text-primary, #172b3b);
        }

        .task-item.completed {
            opacity: .7;
        }

        .task-item.completed .task-content h4 {
            text-decoration: line-through;
        }

        .task-actions {
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
        }

        .empty-state {
            min-height: 110px;
            padding: 20px;
            display: grid;
            place-content: center;
            justify-items: center;
            gap: 10px;
            color: var(--text-secondary, #888);
            text-align: center;
        }

        .empty-state i {
            font-size: 27px;
            opacity: .6;
        }

        .empty-state p {
            margin: 0;
        }

        .mood-options {
            display: grid;
            grid-template-columns: repeat(5, minmax(0, 1fr));
            gap: 7px;
        }

        .mood-button {
            min-width: 0;
            padding: 12px 4px;
            border: 1px solid var(--border-color, #ddd);
            border-radius: 13px;
            background: var(--cream-50, #fff);
            color: var(--text-primary, #172b3b);
            display: grid;
            justify-items: center;
            gap: 8px;
            font: inherit;
            cursor: pointer;
        }

        .mood-button i {
            font-size: 22px;
        }

        .mood-button span {
            font-size: 12px;
        }

        .mood-button.selected {
            border-color: var(--green-600, #368957);
            background: var(--green-100, #e8f4ec);
        }

        .wellbeing-tip {
            margin: 0;
            padding: 11px;
            border-radius: 11px;
            background: var(--cream-50, #fff);
        }

        .achievement-item i {
            color: var(--gold-500, #c99a35);
            font-size: 25px;
        }

        .planner-item {
            grid-template-columns: auto 1fr auto;
            align-items: center;
        }

        .planner-item strong {
            color: var(--green-700, #267347);
        }

        .assistant-status {
            display: flex;
            align-items: flex-start;
            gap: 10px;
            padding: 13px;
            background: var(--green-100, #e8f4ec);
            border-radius: 13px;
        }

        .assistant-status p {
            margin: 0;
        }

        .app-toast {
            position: fixed;
            z-index: 9999;
            bottom: calc(90px + env(safe-area-inset-bottom));
            left: 50%;
            transform: translate(-50%, 15px);
            width: max-content;
            max-width: calc(100% - 32px);
            padding: 12px 18px;
            border-radius: 13px;
            background: var(--navy-900, #172b3b);
            color: #fff;
            box-shadow: 0 8px 25px #0002;
            opacity: 0;
            pointer-events: none;
            transition: opacity .2s ease, transform .2s ease;
            text-align: center;
        }

        .app-toast.visible {
            opacity: 1;
            transform: translate(-50%, 0);
        }

        .app-toast[data-type="error"] {
            background: #a93636;
        }

        .app-toast[data-type="success"] {
            background: var(--green-700, #267347);
        }

        .dynamic-page input,
        .dynamic-page textarea,
        .dynamic-page select,
        .dynamic-page [contenteditable="true"] {
            user-select: text;
            -webkit-user-select: text;
        }

        .dynamic-page button:disabled {
            opacity: .45;
            cursor: not-allowed;
        }

        @keyframes da3miPageIn {
            from {
                opacity: 0;
                transform: translateY(8px);
            }

            to {
                opacity: 1;
                transform: translateY(0);
            }
        }

        @media (max-width: 380px) {
            .mood-options {
                grid-template-columns: repeat(3, minmax(0, 1fr));
            }

            .content-card {
                padding: 14px;
            }
        }

        @media (prefers-reduced-motion: reduce) {
            .dynamic-page,
            .app-toast {
                animation: none !important;
                transition: none !important;
            }
        }
    `;

    document.head.appendChild(style);
}

/* =========================================================
   22. تشغيل التطبيق
   ========================================================= */

function initializeApp() {
    installDynamicStyles();

    connectHomeButtons();

    checkAchievements();

    saveData();
    updateDashboard();

    hideLoader();

    setActiveNavigation("home");

    console.log(
        `${APP.name} v${APP.version} — تم تشغيل التطبيق بنجاح.`
    );
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeApp, {
        once: true
    });
} else {
    initializeApp();
}

/* =========================================================
   نهاية محرك دعمي R
   ========================================================= */
