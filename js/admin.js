const GH_CONFIG_KEY = "quiz_admin_gh_config_v1";
const THEME_KEY = "quiz_platform_theme";

let activeTab = "form-tab";
let formQuestions = [];

// === الوضع الليلي ===
const themeBtn = document.getElementById("btn-theme-toggle");
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(THEME_KEY, theme);
  themeBtn.textContent = theme === "dark" ? "☀️ نهاري" : "🌙 ليلي";
}
applyTheme(localStorage.getItem(THEME_KEY) || "light");
themeBtn.addEventListener("click", () => {
  const next =
    document.documentElement.getAttribute("data-theme") === "dark"
      ? "light"
      : "dark";
  applyTheme(next);
});

// === أدوات مساعدة ===
function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}

function showStatus(elId, msg, isOk) {
  const el = document.getElementById(elId);
  el.textContent = msg;
  el.className = `status-banner ${isOk ? "ok" : "err"}`;
}

// === تحميل قائمة المواد والملفات الحالية من manifest.json ===
async function loadManifestOptions() {
  try {
    const res = await fetch(`./data/manifest.json?t=${Date.now()}`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const manifest = await res.json();

    const datalist = document.getElementById("subject-slug");
    const deleteSelect = document.getElementById("delete-file-select");
    datalist.innerHTML = `<option value="">-- اختر مجلد المادة --</option>`;
    deleteSelect.innerHTML = `<option value="">-- اختر محاضرة للحذف --</option>`;

    (manifest.subjects || []).forEach((subject) => {
      const optSub = document.createElement("option");
      optSub.value = subject.id;
      optSub.textContent = `${subject.id} — ${subject.title}`;
      datalist.appendChild(optSub);

      const group = document.createElement("optgroup");
      group.label = `${subject.title} (${subject.id})`;

      (subject.lectures || []).forEach((lec) => {
        const cleanPath = lec.file.replace(/^\.\//, "");
        const opt = document.createElement("option");
        opt.value = cleanPath;
        opt.textContent = `${lec.title} (${cleanPath.split("/").pop()})`;
        group.appendChild(opt);
      });

      if (subject.examsFile) {
        const cleanExam = subject.examsFile.replace(/^\.\//, "");
        const opt = document.createElement("option");
        opt.value = cleanExam;
        opt.textContent = `ملف النماذج الامتحانية (exams.json)`;
        group.appendChild(opt);
      }

      if (group.children.length > 0) {
        deleteSelect.appendChild(group);
      }
    });
  } catch (err) {
    console.warn("لم يتم العثور على manifest.json حالياً:", err);
  }
}

document
  .getElementById("delete-file-select")
  .addEventListener("change", (e) => {
    if (e.target.value) {
      document.getElementById("delete-custom-path").value = e.target.value;
    }
  });

// === التبديل بين التبويبات ===
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeTab = btn.dataset.tab;
    document
      .querySelectorAll(".tab-btn")
      .forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    document.querySelectorAll(".tab-content").forEach((c) => {
      c.style.display = c.id === activeTab ? "block" : "none";
    });
  });
});

// === الفورم: إضافة سؤال ===
document.getElementById("btn-add-question").addEventListener("click", () => {
  const question = document.getElementById("q-text").value.trim();
  const code = document.getElementById("q-code").value.trim() || null;
  const optInputs = [...document.querySelectorAll(".q-opt")];
  const options = optInputs.map((i) => i.value.trim());
  const correctIndex = parseInt(
    document.querySelector('input[name="correct-opt"]:checked').value,
    10,
  );
  const explanation = document.getElementById("q-exp").value.trim();

  if (!question)
    return showStatus("action-status", "الرجاء كتابة نص السؤال أولاً.", false);
  if (options.some((o) => !o)) {
    return showStatus(
      "action-status",
      "الرجاء تعبئة جميع الخيارات الأربعة.",
      false,
    );
  }

  const fileBase = document
    .getElementById("file-name")
    .value.replace(/\.json$/i, "")
    .toUpperCase();
  const id = `${fileBase || "LEC"}-Q${String(formQuestions.length + 1).padStart(2, "0")}`;

  formQuestions.push({
    id,
    question,
    code,
    options,
    correctIndex,
    explanation,
  });

  document.getElementById("q-text").value = "";
  document.getElementById("q-code").value = "";
  document.getElementById("q-exp").value = "";
  optInputs.forEach((i) => (i.value = ""));
  document.querySelector('input[name="correct-opt"][value="0"]').checked = true;

  renderFormList();
  showStatus("action-status", `تمت إضافة السؤال (${id}) للقائمة.`, true);
});

function renderFormList() {
  document.getElementById("form-q-count").textContent = formQuestions.length;
  const list = document.getElementById("form-questions-list");
  list.innerHTML = "";

  formQuestions.forEach((q, idx) => {
    const div = document.createElement("div");
    div.className = "mini-q-item";
    div.innerHTML = `
      <div>
        <strong>${idx + 1}. ${escapeHtml(q.question)}</strong>
        <div style="font-size:0.82rem; color:var(--muted);">
          الإجابة الصحيحة: ${escapeHtml(q.options[q.correctIndex])}
        </div>
      </div>
      <button class="btn btn-danger btn-sm" type="button">حذف</button>
    `;
    div.querySelector("button").addEventListener("click", () => {
      formQuestions.splice(idx, 1);
      renderFormList();
    });
    list.appendChild(div);
  });
}

// === JSON: رفع وفحص ===
document.getElementById("json-file-input").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  document.getElementById("file-name").value = file.name;
  const reader = new FileReader();
  reader.onload = () => {
    document.getElementById("json-raw").value = reader.result;
    validateJsonBox();
  };
  reader.readAsText(file, "utf-8");
});

function validateJsonBox() {
  try {
    const parsed = JSON.parse(document.getElementById("json-raw").value);
    const list = Array.isArray(parsed) ? parsed : parsed.questions;
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error("الملف لا يحتوي على مصفوفة questions صالحة.");
    }
    list.forEach((q, i) => {
      if (
        !q.question ||
        !Array.isArray(q.options) ||
        typeof q.correctIndex !== "number"
      ) {
        throw new Error(
          `السؤال رقم ${i + 1} ينقصه question أو options أو correctIndex.`,
        );
      }
    });
    showStatus(
      "json-check-banner",
      `✅ الملف سليم 100% ويحتوي على ${list.length} سؤال.`,
      true,
    );
    return parsed;
  } catch (err) {
    showStatus("json-check-banner", `❌ خطأ في JSON: ${err.message}`, false);
    return null;
  }
}

document
  .getElementById("btn-validate-json")
  .addEventListener("click", validateJsonBox);

function buildFinalPayload() {
  const title = document.getElementById("lecture-title").value.trim();
  if (activeTab === "form-tab") {
    if (formQuestions.length === 0) {
      showStatus(
        "action-status",
        "أضف سؤالاً واحداً على الأقل قبل الحفظ.",
        false,
      );
      return null;
    }
    return {
      title:
        title ||
        document.getElementById("file-name").value.replace(/\.json$/i, ""),
      questions: formQuestions,
    };
  } else {
    const parsed = validateJsonBox();
    if (!parsed) {
      showStatus("action-status", "أصلح خطأ الـ JSON أولاً.", false);
      return null;
    }
    if (Array.isArray(parsed) && title) {
      return { title, questions: parsed };
    }
    return parsed;
  }
}

// === تحميل JSON محلياً ===
document.getElementById("btn-download-json").addEventListener("click", () => {
  const payload = buildFinalPayload();
  if (!payload) return;

  let fileName =
    document.getElementById("file-name").value.trim() || "lecture.json";
  if (!fileName.endsWith(".json")) fileName += ".json";

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);

  const slug =
    document.getElementById("subject-slug").value.trim() || "subject";
  showStatus(
    "action-status",
    `✅ تم تنزيل ${fileName}. ضعه داخل data/${slug}/ ثم شغّل: node scripts/generate-manifest.js`,
    true,
  );
});

// === إعدادات GitHub ===
const savedGh = JSON.parse(localStorage.getItem(GH_CONFIG_KEY) || "{}");
if (savedGh.owner) document.getElementById("gh-owner").value = savedGh.owner;
if (savedGh.repo) document.getElementById("gh-repo").value = savedGh.repo;
if (savedGh.branch) document.getElementById("gh-branch").value = savedGh.branch;
if (savedGh.token) document.getElementById("gh-token").value = savedGh.token;

function getGhConfig() {
  return {
    owner: document.getElementById("gh-owner").value.trim(),
    repo: document.getElementById("gh-repo").value.trim(),
    branch: document.getElementById("gh-branch").value.trim() || "main",
    token: document.getElementById("gh-token").value.trim(),
  };
}

document.getElementById("btn-save-gh").addEventListener("click", () => {
  localStorage.setItem(GH_CONFIG_KEY, JSON.stringify(getGhConfig()));
  showStatus("gh-save-status", "✅ تم حفظ إعدادات GitHub في متصفحك فقط.", true);
});

// === النشر المباشر على GitHub ===
document
  .getElementById("btn-publish-github")
  .addEventListener("click", async () => {
    try {
      const payload = buildFinalPayload();
      if (!payload) return;

      const { owner, repo, branch, token } = getGhConfig();
      const slug = document.getElementById("subject-slug").value.trim();
      let fileName = document.getElementById("file-name").value.trim();

      if (!owner || !repo || !token) {
        throw new Error(
          "أدخل اسم المستودع والـ Token في إعدادات GitHub بالأعلى أولاً.",
        );
      }
      if (!slug || !fileName) {
        throw new Error("الرجاء تحديد مجلد المادة واسم الملف.");
      }
      if (slug.includes("..") || fileName.includes("..")) {
        throw new Error("مسار الملف غير صالح.");
      }
      if (!fileName.endsWith(".json")) fileName += ".json";

      const filePath = `data/${slug}/${fileName}`;
      const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`;
      const headers = {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      };

      showStatus("action-status", "⏳ جاري رفع الملف إلى GitHub...", true);

      let sha = undefined;
      const checkRes = await fetch(`${apiUrl}?ref=${branch}`, { headers });
      if (checkRes.ok) {
        const existing = await checkRes.json();
        sha = existing.sha;
      }

      const body = {
        message: `${sha ? "Update" : "Add"} ${filePath} via Admin Panel`,
        content: utf8ToBase64(JSON.stringify(payload, null, 2)),
        branch,
      };
      if (sha) body.sha = sha;

      const putRes = await fetch(apiUrl, {
        method: "PUT",
        headers,
        body: JSON.stringify(body),
      });

      if (!putRes.ok) {
        const errData = await putRes.json();
        throw new Error(errData.message || `HTTP ${putRes.status}`);
      }

      showStatus(
        "action-status",
        `✅ تم نشر ${filePath} بنجاح! خلال ~30 ثانية سيحدّث GitHub Actions الموقع تلقائياً.`,
        true,
      );
    } catch (err) {
      showStatus("action-status", `❌ ${err.message}`, false);
    }
  });

// === الحذف المباشر من GitHub ===
document
  .getElementById("btn-delete-github")
  .addEventListener("click", async () => {
    try {
      const { owner, repo, branch, token } = getGhConfig();
      if (!owner || !repo || !token) {
        throw new Error(
          "أدخل اسم المستودع والـ Token في إعدادات GitHub بالأعلى أولاً.",
        );
      }

      let filePath = document.getElementById("delete-custom-path").value.trim();
      if (!filePath) {
        filePath = document.getElementById("delete-file-select").value.trim();
      }
      filePath = filePath.replace(/^\.?\//, "");

      if (!filePath) {
        throw new Error("اختر محاضرة أو اكتب مسار الملف المراد حذفه.");
      }
      if (!filePath.startsWith("data/") || filePath.includes("..")) {
        throw new Error(
          "لأمان الموقع، يُسمح فقط بحذف الملفات الموجودة داخل مجلد data/ .",
        );
      }

      const ok = confirm(
        `هل أنت متأكد تماماً من حذف الملف:\n${filePath}\nمن المستودع؟`,
      );
      if (!ok) return;

      const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`;
      const headers = {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      };

      showStatus(
        "delete-status",
        "⏳ جاري التحقق من الملف وحذفه من GitHub...",
        true,
      );

      const checkRes = await fetch(`${apiUrl}?ref=${branch}`, { headers });
      if (!checkRes.ok) {
        throw new Error("الملف غير موجود في المستودع أو المسار غير صحيح.");
      }
      const existing = await checkRes.json();

      const delRes = await fetch(apiUrl, {
        method: "DELETE",
        headers,
        body: JSON.stringify({
          message: `Delete ${filePath} via Admin Panel`,
          sha: existing.sha,
          branch,
        }),
      });

      if (!delRes.ok) {
        const errData = await delRes.json();
        throw new Error(errData.message || `HTTP ${delRes.status}`);
      }

      const selectEl = document.getElementById("delete-file-select");
      [...selectEl.options].forEach((opt) => {
        if (opt.value === filePath) opt.remove();
      });
      document.getElementById("delete-custom-path").value = "";

      showStatus(
        "delete-status",
        `✅ تم حذف ${filePath} بنجاح! خلال ~30 ثانية سيزيله GitHub Actions من الموقع تلقائياً.`,
        true,
      );
    } catch (err) {
      showStatus("delete-status", `❌ ${err.message}`, false);
    }
  });

// === جلب المجلدات مباشرة من GitHub ودمجها مع القائمة ===
async function loadGitHubFolders() {
  const { owner, repo, branch, token } = getGhConfig();
  if (!owner || !repo) return;

  const datalist = document.getElementById("subject-slug");
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/data?ref=${branch}`;
  const headers = { Accept: "application/vnd.github+json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const res = await fetch(apiUrl, { headers, cache: "no-store" });
    if (!res.ok) return;
    const items = await res.json();
    if (!Array.isArray(items)) return;

    const existingValues = new Set([...datalist.options].map((o) => o.value));

    items
      .filter((item) => item.type === "dir" && !item.name.startsWith("."))
      .forEach((dir) => {
        if (!existingValues.has(dir.name)) {
          const opt = document.createElement("option");
          opt.value = dir.name;
          opt.textContent = `${dir.name} (من GitHub)`;
          datalist.appendChild(opt);
        }
      });
  } catch (err) {
    console.warn("تعذر جلب المجلدات من GitHub:", err);
  }
}

// === إنشاء مجلد مادة جديدة (عبر إنشاء meta.json بداخله) ===
document.getElementById("btn-create-subject").addEventListener("click", async () => {
  try {
    const { owner, repo, branch, token } = getGhConfig();
    if (!owner || !repo || !token) {
      throw new Error("أدخل اسم المستودع والـ Token في إعدادات GitHub بالأعلى أولاً.");
    }

    const rawSlug = document.getElementById("new-sub-slug").value.trim().toLowerCase();
    const title = document.getElementById("new-sub-title").value.trim();
    const icon = document.getElementById("new-sub-icon").value.trim() || "📘";
    const subtitle =
      document.getElementById("new-sub-subtitle").value.trim() ||
      "اختبارات أتمتة حسب المحاضرات مع نماذج امتحانية";

    if (!rawSlug || !title) {
      throw new Error("الرجاء كتابة اسم المجلد واسم المادة.");
    }
    if (!/^[a-z0-9-_]+$/.test(rawSlug)) {
      throw new Error("اسم المجلد يجب أن يحتوي فقط على أحرف إنكليزية وأرقام وشرطة (- أو _) بدون مسافات.");
    }

    const metaPayload = {
      title,
      subtitle,
      icon,
      randomExamCount: 50,
      examDurationMinutes: 60,
    };

    const filePath = `data/${rawSlug}/meta.json`;
    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`;
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
    };

    showStatus("create-sub-status", "⏳ جاري إنشاء المجلد على GitHub...", true);

    // التحقق من عدم وجود المجلد مسبقاً
    const checkRes = await fetch(`${apiUrl}?ref=${branch}`, { headers });
    if (checkRes.ok) {
      throw new Error(`المجلد data/${rawSlug} موجود مسبقاً!`);
    }

    const putRes = await fetch(apiUrl, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        message: `Create subject folder ${rawSlug} via Admin Panel`,
        content: utf8ToBase64(JSON.stringify(metaPayload, null, 2)),
        branch,
      }),
    });

    if (!putRes.ok) {
      const errData = await putRes.json();
      throw new Error(errData.message || `HTTP ${putRes.status}`);
    }

    // إضافته فوراً للقائمة وتحديده جاهزاً لرفع المحاضرات
    const datalist = document.getElementById("subject-slug");
    const opt = document.createElement("option");
    opt.value = rawSlug;
    opt.textContent = title;
    datalist.appendChild(opt);
    document.getElementById("subject-slug").value = rawSlug;

    document.getElementById("new-sub-slug").value = "";
    document.getElementById("new-sub-title").value = "";

    showStatus(
      "create-sub-status",
      `✅ تم إنشاء المجلد ${rawSlug} بنجاح وتم تحديده بالأسفل! سيظهر بالموقع خلال ~30 ثانية.`,
      true
    );
  } catch (err) {
    showStatus("create-sub-status", `❌ ${err.message}`, false);
  }
});

// تحديث المجلدات تلقائياً عند حفظ إعدادات GitHub أيضاً
document.getElementById("btn-save-gh").addEventListener("click", loadGitHubFolders);

// تحميل القوائم عند فتح الصفحة
loadManifestOptions().then(loadGitHubFolders);

