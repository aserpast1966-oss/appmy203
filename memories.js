/* =========================================================
   DA3MI R — MEMORIES MODULE
   Private memories with text, image and video
   Requires: window.DA3MI_AUTH.client
   ========================================================= */

(() => {
  "use strict";

  const TABLE = "da3mi_memories";
  const BUCKET = "da3mi-memories";
  const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
  const MAX_VIDEO_BYTES = 20 * 1024 * 1024;
  const SIGNED_URL_SECONDS = 15 * 60;

  const ALLOWED_TYPES = {
    "image/jpeg": { kind: "image", extension: "jpg" },
    "image/png": { kind: "image", extension: "png" },
    "image/webp": { kind: "image", extension: "webp" },
    "video/mp4": { kind: "video", extension: "mp4" },
    "video/webm": { kind: "video", extension: "webm" }
  };

  const $ = (selector, parent) => parent.querySelector(selector);

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(label, action, className = "dm-button") {
    const node = element("button", className, label);
    node.type = "button";
    node.dataset.memoryAction = action;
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

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("ar", {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(date);
  }

  function safeFileInfo(file) {
    const info = ALLOWED_TYPES[file.type];
    if (!info) {
      throw new Error("نوع الملف غير مدعوم. استخدمي JPG أو PNG أو WEBP أو MP4 أو WEBM.");
    }

    const max = info.kind === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
    if (file.size <= 0 || file.size > max) {
      const limit = info.kind === "image" ? "8 ميغابايت" : "20 ميغابايت";
      throw new Error(`حجم الملف يتجاوز الحد المسموح (${limit}).`);
    }

    return info;
  }

  function makeStoragePath(userId, memoryId, file, info) {
    const random = globalThis.crypto?.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    return `${userId}/${memoryId}/${random}.${info.extension}`;
  }

  async function getContext() {
    const auth = window.DA3MI_AUTH;
    const client = auth?.client;

    if (!client) {
      throw new Error("تعذر الاتصال بخدمة الحسابات. أعيدي تحميل التطبيق.");
    }

    const { data, error } = await client.auth.getUser();
    if (error) throw error;
    if (!data?.user?.id) {
      throw new Error("سجّلي الدخول أولاً لاستخدام ذكرياتي.");
    }

    return { client, user: data.user };
  }

  function setBusy(form, busy) {
    form.querySelectorAll("button, input, textarea").forEach(control => {
      control.disabled = busy;
    });
  }

  async function getSignedMediaUrl(client, path) {
    const { data, error } = await client.storage
      .from(BUCKET)
      .createSignedUrl(path, SIGNED_URL_SECONDS);

    if (error) throw error;
    return data?.signedUrl || "";
  }

  /* =========================================================
     المعاينة الكاملة (Lightbox)
     ========================================================= */

  function closeLightbox() {
    const existing = document.getElementById("dm-lightbox");
    if (!existing) return;

    const video = existing.querySelector("video");
    if (video) video.pause();

    existing.remove();
    document.body.style.overflow = "";
  }

  function openLightbox(kind, url, title) {
    closeLightbox();

    const overlay = element("div", "dm-lightbox");
    overlay.id = "dm-lightbox";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-label", "معاينة الوسائط");

    const closeBtn = element("button", "dm-lightbox-close");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "إغلاق المعاينة");
    closeBtn.appendChild(element("i", "fa-solid fa-xmark"));

    const titleEl = element("p", "dm-lightbox-title", title || "");

    let media;
    if (kind === "image") {
      media = element("img", "dm-lightbox-media");
      media.src = url;
      media.alt = title || "معاينة الصورة";
    } else {
      media = element("video", "dm-lightbox-media");
      media.src = url;
      media.controls = true;
      media.playsInline = true;
      media.preload = "metadata";
    }

    closeBtn.addEventListener("click", closeLightbox);

    overlay.addEventListener("click", event => {
      if (event.target === overlay) closeLightbox();
    });

    overlay.append(closeBtn, titleEl, media);
    document.body.appendChild(overlay);
    document.body.style.overflow = "hidden";
  }

  /* =========================================================
     بطاقة الذكرى في الأرشيف
     ========================================================= */

  function renderMemoryCard(memory, client, userId, onEdit, onDelete) {
    const card = element("article", "dm-memory-card");
    card.dataset.memoryId = memory.id;

    const heading = element("div", "dm-memory-heading");
    heading.append(
      element("h3", "", memory.title),
      element("time", "", formatDate(memory.created_at))
    );
    card.appendChild(heading);

    if (memory.content) {
      const content = element("p", "dm-memory-content", memory.content);
      card.appendChild(content);
    }

    const mediaBox = element("div", "dm-memory-media");
    if (memory.media_path && memory.media_type) {
      const loading = element("p", "dm-memory-media-loading", "جارٍ تحميل المرفق...");
      mediaBox.appendChild(loading);

      getSignedMediaUrl(client, memory.media_path)
        .then(url => {
          if (!url || !mediaBox.isConnected) return;
          mediaBox.replaceChildren();

          const openPreview = () => {
            getSignedMediaUrl(client, memory.media_path)
              .then(fresh => openLightbox(memory.media_type, fresh || url, memory.title))
              .catch(() => openLightbox(memory.media_type, url, memory.title));
          };

          if (memory.media_type === "image") {
            const image = element("img", "dm-memory-image dm-media-clickable");
            image.src = url;
            image.alt = memory.title;
            image.loading = "lazy";
            image.title = "اضغطي للمعاينة";
            image.addEventListener("click", openPreview);
            mediaBox.appendChild(image);
          } else {
            const video = element("video", "dm-memory-video");
            video.src = url;
            video.controls = true;
            video.playsInline = true;
            video.preload = "metadata";
            video.setAttribute("aria-label", memory.title);
            mediaBox.appendChild(video);

            const fullButton = button(
              "معاينة كاملة",
              "fullscreen",
              "dm-button dm-button-secondary dm-media-fullbutton"
            );
            fullButton.addEventListener("click", openPreview);
            mediaBox.appendChild(fullButton);
          }
        })
        .catch(() => {
          if (mediaBox.isConnected) {
            mediaBox.replaceChildren(
              element("p", "dm-memory-media-error", "تعذر تحميل المرفق حالياً.")
            );
          }
        });

      card.appendChild(mediaBox);
    }

    const actions = element("div", "dm-memory-actions");
    const edit = button("تعديل", "edit", "dm-button dm-button-secondary");
    const remove = button("حذف", "delete", "dm-button dm-button-danger");

    edit.addEventListener("click", () => onEdit(memory));
    remove.addEventListener("click", () => onDelete(memory));

    actions.append(edit, remove);
    card.appendChild(actions);
    return card;
  }

  /* =========================================================
     تركيب واجهة الذكريات
     ========================================================= */

  async function mount(root) {
    if (!root || root.dataset.memoriesMounted === "true") return;
    root.dataset.memoriesMounted = "true";

    const shell = element("section", "da3mi-memories");
    shell.appendChild(element("div", "dm-heading",
      "اكتبي اللحظات التي تحبين الاحتفاظ بها، واجمعيها في أرشيفك الخاص."
    ));

    const form = element("form", "dm-form");
    form.noValidate = true;

    const formTitle = element("h3", "", "ذكرى جديدة");
    const title = element("input", "dm-input");
    title.type = "text";
    title.maxLength = 180;
    title.required = true;
    title.placeholder = "عنوان الذكرى";

    const content = element("textarea", "dm-textarea");
    content.maxLength = 12000;
    content.rows = 4;
    content.placeholder = "اكتبي تفاصيل الذكرى أو اتركيها فارغة إذا أرفقتِ صورة أو فيديو...";

    const fileLabel = element("div", "dm-file-label");
    fileLabel.appendChild(element("span", "", "إرفاق صورة أو فيديو (اختياري)"));

    const fileButtons = element("div", "dm-file-buttons");

    const imageButton = button("اختيار صورة", "pick-image", "dm-button dm-button-secondary dm-file-button");
    const videoButton = button("اختيار فيديو", "pick-video", "dm-button dm-button-secondary dm-file-button");

    const fileImage = element("input", "dm-file-input-hidden");
    fileImage.type = "file";
    fileImage.accept = "image/*";

    const fileVideo = element("input", "dm-file-input-hidden");
    fileVideo.type = "file";
    fileVideo.accept = "video/*";

    fileButtons.append(imageButton, videoButton);
    fileLabel.append(fileButtons, fileImage, fileVideo);

    const fileHint = element("small", "dm-hint",
      "الصور حتى 8 MB والفيديو حتى 20 MB. الأنواع المدعومة: JPG وPNG وWEBP وMP4 وWEBM. اضغطي على الصورة أو زر المعاينة الكاملة في الأرشيف لعرض الوسائط بحجم كامل."
    );

    const preview = element("div", "dm-new-preview");
    const submit = element("button", "dm-button dm-button-primary", "حفظ الذكرى");
    submit.type = "submit";

    const cancel = button("إلغاء التعديل", "cancel-edit", "dm-button dm-button-secondary");
    cancel.hidden = true;

    form.append(formTitle, title, content, fileLabel, fileHint, preview, submit, cancel);

    const archive = element("section", "dm-archive");
    const archiveHead = element("div", "dm-archive-head");
    archiveHead.appendChild(element("h3", "", "أرشيف ذكرياتي"));

    const search = element("input", "dm-input dm-search");
    search.type = "search";
    search.placeholder = "ابحثي في عناوين الذكريات ومحتواها...";
    search.setAttribute("aria-label", "البحث في الذكريات");

    const list = element("div", "dm-memory-list");
    const status = element("p", "dm-status", "جارٍ تحميل ذكرياتك...");

    archive.append(archiveHead, search, status, list);
    shell.append(form, archive);
    root.appendChild(shell);

    let context;
    let memories = [];
    let editingId = null;
    let selectedFile = null;
    let previewObjectUrl = null;

    function releasePreviewUrl() {
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = null;
      }
    }

    function clearFileInputs() {
      fileImage.value = "";
      fileVideo.value = "";
      selectedFile = null;
    }

    function resetForm() {
      editingId = null;
      form.reset();
      clearFileInputs();
      releasePreviewUrl();
      formTitle.textContent = "ذكرى جديدة";
      submit.textContent = "حفظ الذكرى";
      cancel.hidden = true;
      preview.replaceChildren();
    }

    function showFilePreview(chosenFile) {
      releasePreviewUrl();
      preview.replaceChildren();
      if (!chosenFile) return;

      let info;
      try {
        info = safeFileInfo(chosenFile);
      } catch (error) {
        toast(error.message, "error");
        clearFileInputs();
        return;
      }

      /*
         نحتفظ بالرابط المؤقت حياً طوال مدة المعاينة،
         ولا نحذفه إلا عند استبدال المعاينة أو إلغاء
         النموذج، حتى لا يتقطع تشغيل الفيديو.
      */
      const objectUrl = URL.createObjectURL(chosenFile);
      previewObjectUrl = objectUrl;

      let media;

      if (info.kind === "image") {
        media = element("img", "dm-preview-image");
        media.alt = "معاينة المرفق";
      } else {
        media = element("video", "dm-preview-video");
        media.controls = true;
        media.playsInline = true;
        media.preload = "auto";
      }

      media.src = objectUrl;
      preview.appendChild(media);
    }

    function renderList() {
      const term = search.value.trim().toLocaleLowerCase();
      const filtered = memories.filter(memory => {
        const haystack = `${memory.title || ""} ${memory.content || ""}`.toLocaleLowerCase();
        return haystack.includes(term);
      });

      list.replaceChildren();

      if (!memories.length) {
        status.textContent = "لا توجد ذكريات بعد. ابدئي بإضافة أول ذكرى.";
        return;
      }

      if (!filtered.length) {
        status.textContent = "لم نعثر على ذكرى تطابق البحث.";
        return;
      }

      status.textContent = `${filtered.length} ذكرى`;
      filtered.forEach(memory => {
        list.appendChild(
          renderMemoryCard(memory, context.client, context.user.id, beginEdit, deleteMemory)
        );
      });
    }

    function beginEdit(memory) {
      editingId = memory.id;
      title.value = memory.title || "";
      content.value = memory.content || "";
      clearFileInputs();
      releasePreviewUrl();
      preview.replaceChildren(
        element("small", "dm-hint",
          memory.media_path
            ? "المرفق الحالي محفوظ. اختاري ملفاً جديداً لاستبداله."
            : "لا يوجد مرفق حالي."
        )
      );
      formTitle.textContent = "تعديل الذكرى";
      submit.textContent = "حفظ التعديلات";
      cancel.hidden = false;
      form.scrollIntoView({ behavior: "smooth", block: "start" });
      title.focus();
    }

    async function refresh() {
      status.textContent = "جارٍ تحديث الأرشيف...";
      const { data, error } = await context.client
        .from(TABLE)
        .select("id,title,content,media_path,media_type,created_at,updated_at")
        .eq("user_id", context.user.id)
        .order("created_at", { ascending: false })
        .limit(500);

      if (error) throw error;
      memories = Array.isArray(data) ? data : [];
      renderList();
    }

    async function deleteMemory(memory) {
      const accepted = window.confirm(`هل تريدين حذف الذكرى «${memory.title}»؟`);
      if (!accepted) return;

      try {
        const { error } = await context.client
          .from(TABLE)
          .delete()
          .eq("id", memory.id)
          .eq("user_id", context.user.id);

        if (error) throw error;

        if (memory.media_path) {
          const { error: storageError } = await context.client.storage
            .from(BUCKET)
            .remove([memory.media_path]);

          if (storageError) {
            console.warn("Memory media cleanup failed:", storageError);
          }
        }

        memories = memories.filter(item => item.id !== memory.id);
        renderList();
        if (editingId === memory.id) resetForm();
        toast("تم حذف الذكرى.");
      } catch (error) {
        console.error("Delete memory:", error);
        toast("تعذر حذف الذكرى. حاولي مرة أخرى.", "error");
      }
    }

    imageButton.addEventListener("click", () => fileImage.click());
    videoButton.addEventListener("click", () => fileVideo.click());

    fileImage.addEventListener("change", () => {
      const picked = fileImage.files?.[0] || null;
      if (!picked) return;
      fileVideo.value = "";
      selectedFile = picked;
      showFilePreview(picked);
    });

    fileVideo.addEventListener("change", () => {
      const picked = fileVideo.files?.[0] || null;
      if (!picked) return;
      fileImage.value = "";
      selectedFile = picked;
      showFilePreview(picked);
    });

    search.addEventListener("input", renderList);
    cancel.addEventListener("click", resetForm);

    form.addEventListener("submit", async event => {
      event.preventDefault();

      const memoryTitle = title.value.trim();
      const memoryContent = content.value.trim();
      const chosenFile = selectedFile;

      if (!memoryTitle) {
        toast("اكتبي عنوان الذكرى أولاً.", "error");
        title.focus();
        return;
      }

      if (!memoryContent && !chosenFile && !editingId) {
        toast("أضيفي نصاً أو أرفقي صورة أو فيديو.", "error");
        return;
      }

      let info = null;
      if (chosenFile) {
        try {
          info = safeFileInfo(chosenFile);
        } catch (error) {
          toast(error.message, "error");
          return;
        }
      }

      setBusy(form, true);

      let uploadedPath = null;
      let databaseSaved = false;
      const wasEditing = Boolean(editingId);

      try {
        const editingMemory = editingId
          ? memories.find(item => item.id === editingId)
          : null;

        const memoryId = editingId || (
          globalThis.crypto?.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`
        );

        let mediaPath = editingMemory?.media_path || null;
        let mediaType = editingMemory?.media_type || null;

        if (chosenFile && info) {
          uploadedPath = makeStoragePath(context.user.id, memoryId, chosenFile, info);

          const { error: uploadError } = await context.client.storage
            .from(BUCKET)
            .upload(uploadedPath, chosenFile, {
              cacheControl: "3600",
              contentType: chosenFile.type,
              upsert: false
            });

          if (uploadError) throw uploadError;

          mediaPath = uploadedPath;
          mediaType = info.kind;
        }

        const payload = {
          title: memoryTitle,
          content: memoryContent,
          media_path: mediaPath,
          media_type: mediaType,
          updated_at: new Date().toISOString()
        };

        if (editingId) {
          const { error } = await context.client
            .from(TABLE)
            .update(payload)
            .eq("id", editingId)
            .eq("user_id", context.user.id);

          if (error) throw error;
          databaseSaved = true;

          if (chosenFile && editingMemory?.media_path) {
            const { error: cleanupError } = await context.client.storage
              .from(BUCKET)
              .remove([editingMemory.media_path]);

            if (cleanupError) {
              console.warn("Old memory media cleanup failed:", cleanupError);
            }
          }
        } else {
          const { error } = await context.client
            .from(TABLE)
            .insert({
              id: memoryId,
              user_id: context.user.id,
              ...payload,
              created_at: new Date().toISOString()
            });

          if (error) throw error;
          databaseSaved = true;
        }

        resetForm();

        try {
          await refresh();
          toast(wasEditing ? "تم تحديث الذكرى." : "تم حفظ الذكرى.");
        } catch (refreshError) {
          console.warn("Memory saved, archive refresh failed:", refreshError);
          toast("تم الحفظ، لكن تعذر تحديث الأرشيف. أعيدي فتح الصفحة.", "error");
        }
      } catch (error) {
        console.error("Save memory:", error);

        if (uploadedPath && !databaseSaved) {
          await context.client.storage.from(BUCKET).remove([uploadedPath]).catch(() => {});
        }

        toast(
          error?.message || "تعذر حفظ الذكرى. تحققي من الاتصال وحاولي مجدداً.",
          "error"
        );
      } finally {
        setBusy(form, false);
      }
    });

    try {
      context = await getContext();
      await refresh();
    } catch (error) {
      console.error("Memories initialization:", error);
      status.textContent = error?.message || "تعذر تحميل الذكريات.";
      toast("تعذر تحميل مساحة الذكريات.", "error");
      form.querySelectorAll("input, textarea, button").forEach(control => {
        control.disabled = true;
      });
    }
  }

  window.Da3miMemories = Object.freeze({ mount });
})();