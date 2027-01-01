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

(() => {
  // عدّل هذه الدالة إذا كان اسم مفتاح التوكن أو معرف الـ input مختلفاً عندك
  function getRepoConfig() {
    const tokenInput = document.querySelector("#github-token, #gh-token, #token");
    const token = (tokenInput?.value || localStorage.getItem("github_token") || localStorage.getItem("gh_token") || "").trim();
    return {
      owner: "abdullah-abdoh",
      repo: "svu-quizzes",
      branch: "main",
      token
    };
  }

  const els = {
    folderSelect: document.getElementById("mgr-folder-select"),
    refreshBtn: document.getElementById("mgr-refresh-btn"),
    actionsBox: document.getElementById("mgr-folder-actions"),
    renameInput: document.getElementById("mgr-rename-input"),
    renameBtn: document.getElementById("mgr-rename-btn"),
    filesCount: document.getElementById("mgr-files-count"),
    selectAll: document.getElementById("mgr-select-all"),
    filesList: document.getElementById("mgr-files-list"),
    deleteFilesBtn: document.getElementById("mgr-delete-files-btn"),
    deleteFolderBtn: document.getElementById("mgr-delete-folder-btn"),
    status: document.getElementById("mgr-status")
  };

  if (!els.folderSelect) return;

  function setStatus(msg, color = "#94a3b8") {
    els.status.style.color = color;
    els.status.textContent = msg;
  }

  async function ghFetch(url, token, options = {}) {
    const res = await fetch(url, {
      ...options,
      headers: {
        Accept: "application/vnd.github+json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `HTTP ${res.status}`);
    }
    return res.json();
  }

  // جلب شجرة الفرع الحالية
  async function getFullTree({ owner, repo, branch, token }) {
    const ref = await ghFetch(`https://api.github.com/repos/${owner}/${repo}/git/ref/heads/${branch}`, token);
    const commitSha = ref.object.sha;
    const commit = await ghFetch(`https://api.github.com/repos/${owner}/${repo}/git/commits/${commitSha}`, token);
    const baseTreeSha = commit.tree.sha;
    const treeData = await ghFetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/${baseTreeSha}?recursive=1`, token);
    return { commitSha, baseTreeSha, tree: treeData.tree };
  }

  // تنفيذ تعديل Tree بـ Commit واحد
  async function commitTreeChanges(cfg, { commitSha, baseTreeSha }, treeUpdates, message) {
    const newTree = await ghFetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}/git/trees`, cfg.token, {
      method: "POST",
      body: JSON.stringify({ base_tree: baseTreeSha, tree: treeUpdates })
    });
    const newCommit = await ghFetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}/git/commits`, cfg.token, {
      method: "POST",
      body: JSON.stringify({ message, tree: newTree.sha, parents: [commitSha] })
    });
    await ghFetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}/git/refs/heads/${cfg.branch}`, cfg.token, {
      method: "PATCH",
      body: JSON.stringify({ sha: newCommit.sha })
    });
  }

  let cachedBlobs = [];

  // 1. تحميل المجلدات داخل data/
  async function loadFolders() {
    const cfg = getRepoConfig();
    if (!cfg.token) {
      setStatus("أدخل الـ GitHub Token أولاً ثم اضغط تحديث.", "#f59e0b");
      return;
    }
    try {
      setStatus("⏳ جاري جلب المجلدات...", "#38bdf8");
      const { tree } = await getFullTree(cfg);
      cachedBlobs = tree.filter(item => item.type === "blob" && item.path.startsWith("data/"));

      const folders = [...new Set(
        cachedBlobs
          .map(b => b.path.split("/")[1])
          .filter(Boolean)
      )].sort();

      els.folderSelect.innerHTML = `<option value="">-- اختر مجلداً (${folders.length}) --</option>` +
        folders.map(f => `<option value="${f}">${f}</option>`).join("");

      els.actionsBox.style.display = "none";
      setStatus("✅ تم تحديث القائمة.", "#22c55e");
    } catch (e) {
      setStatus(`❌ خطأ في الجلب: ${e.message}`, "#ef4444");
    }
  }

  // 2. عرض الملفات داخل المجلد المختار
  function renderFiles(folder) {
    if (!folder) {
      els.actionsBox.style.display = "none";
      return;
    }
    const prefix = `data/${folder}/`;
    const files = cachedBlobs.filter(b => b.path.startsWith(prefix));
    els.filesCount.textContent = files.length;
    els.renameInput.value = folder;
    els.selectAll.checked = false;

    els.filesList.innerHTML = files.map(f => {
      const rel = f.path.slice(prefix.length);
      return `
        <label style="display: flex; align-items: center; gap: 8px; color: #e2e8f0; cursor: pointer; padding: 4px 6px; border-radius: 4px;">
          <input type="checkbox" class="mgr-file-cb" value="${f.path}" />
          <span dir="ltr" style="font-family: monospace; font-size: 0.9rem;">${rel}</span>
        </label>`;
    }).join("");

    els.actionsBox.style.display = "block";
    setStatus("");
  }

  // 3. حذف الملفات المحددة
  async function deleteSelectedFiles() {
    const cfg = getRepoConfig();
    const folder = els.folderSelect.value;
    const selected = [...document.querySelectorAll(".mgr-file-cb:checked")].map(cb => cb.value);

    if (!selected.length) return setStatus("اختر ملفاً واحداً على الأقل.", "#f59e0b");
    if (!confirm(`هل أنت متأكد من حذف ${selected.length} ملف(ات) من مجلد ${folder}؟`)) return;

    try {
      setStatus("⏳ جاري حذف الملفات...", "#38bdf8");
      const treeInfo = await getFullTree(cfg);
      const updates = selected.map(path => ({ path, mode: "100644", type: "blob", sha: null }));
      await commitTreeChanges(cfg, treeInfo, updates, `Delete ${selected.length} file(s) from data/${folder}`);
      await loadFolders();
      if ([...els.folderSelect.options].some(o => o.value === folder)) {
        els.folderSelect.value = folder;
        renderFiles(folder);
      }
      setStatus("✅ تم حذف الملفات المحددة بنجاح (بـ Commit واحد).", "#22c55e");
    } catch (e) {
      setStatus(`❌ فشل الحذف: ${e.message}`, "#ef4444");
    }
  }

  // 4. حذف المجلد بالكامل
  async function deleteWholeFolder() {
    const cfg = getRepoConfig();
    const folder = els.folderSelect.value;
    if (!folder) return;
    if (!confirm(`⚠️ تحذير: سيتم حذف المجلد "data/${folder}" بالكامل مع جميع ملفاته!\nهل أنت متأكد؟`)) return;

    try {
      setStatus(`⏳ جاري حذف المجلد ${folder}...`, "#38bdf8");
      const treeInfo = await getFullTree(cfg);
      const prefix = `data/${folder}/`;
      const targets = treeInfo.tree.filter(item => item.type === "blob" && item.path.startsWith(prefix));
      if (!targets.length) return setStatus("المجلد فارغ أو غير موجود.", "#f59e0b");

      const updates = targets.map(t => ({ path: t.path, mode: t.mode, type: "blob", sha: null }));
      await commitTreeChanges(cfg, treeInfo, updates, `Delete entire folder data/${folder}`);
      await loadFolders();
      setStatus(`✅ تم حذف المجلد ${folder} بالكامل بنجاح.`, "#22c55e");
    } catch (e) {
      setStatus(`❌ فشل حذف المجلد: ${e.message}`, "#ef4444");
    }
  }

  // 5. تعديل اسم المجلد
  async function renameFolder() {
    const cfg = getRepoConfig();
    const oldFolder = els.folderSelect.value;
    const newFolder = els.renameInput.value.trim();

    if (!oldFolder || !newFolder || newFolder === oldFolder) return;
    if (!/^[a-zA-Z0-9_-]+$/.test(newFolder)) {
      return setStatus("❌ الاسم يجب أن يحتوي فقط على أحرف إنكليزية وأرقام و - أو _ بدون فراغات.", "#ef4444");
    }
    if ([...els.folderSelect.options].some(o => o.value === newFolder)) {
      return setStatus("❌ يوجد مجلد بهذا الاسم بالفعل.", "#ef4444");
    }
    if (!confirm(`تغيير اسم المجلد من "${oldFolder}" إلى "${newFolder}"؟`)) return;

    try {
      setStatus("⏳ جاري إعادة تسمية المجلد...", "#38bdf8");
      const treeInfo = await getFullTree(cfg);
      const oldPrefix = `data/${oldFolder}/`;
      const newPrefix = `data/${newFolder}/`;
      const targets = treeInfo.tree.filter(item => item.type === "blob" && item.path.startsWith(oldPrefix));

      const updates = [];
      for (const t of targets) {
        updates.push({ path: newPrefix + t.path.slice(oldPrefix.length), mode: t.mode, type: "blob", sha: t.sha });
        updates.push({ path: t.path, mode: t.mode, type: "blob", sha: null });
      }

      await commitTreeChanges(cfg, treeInfo, updates, `Rename folder data/${oldFolder} -> data/${newFolder}`);
      await loadFolders();
      els.folderSelect.value = newFolder;
      renderFiles(newFolder);
      setStatus(`✅ تم تغيير اسم المجلد إلى ${newFolder} بنجاح.`, "#22c55e");
    } catch (e) {
      setStatus(`❌ فشل تعديل الاسم: ${e.message}`, "#ef4444");
    }
  }

  // ربط الأحداث
  els.refreshBtn.addEventListener("click", loadFolders);
  els.folderSelect.addEventListener("change", e => renderFiles(e.target.value));
  els.selectAll.addEventListener("change", e => {
    document.querySelectorAll(".mgr-file-cb").forEach(cb => cb.checked = e.target.checked);
  });
  els.deleteFilesBtn.addEventListener("click", deleteSelectedFiles);
  els.deleteFolderBtn.addEventListener("click", deleteWholeFolder);
  els.renameBtn.addEventListener("click", renameFolder);

  // تحميل تلقائي إذا كان التوكن محفوظاً
  if (getRepoConfig().token) loadFolders();
})();