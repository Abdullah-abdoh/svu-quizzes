const GH_CONFIG_KEY = "quiz_admin_gh_config_v1";
const THEME_KEY = "quiz_platform_theme";

let activeTab = "form-tab";
let formQuestions = [];

// ==========================================================================
// 1. الوضع الليلي (Theme Toggle)
// ==========================================================================
const themeBtn = document.getElementById("btn-theme-toggle");

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(THEME_KEY, theme);
  if (themeBtn) {
    themeBtn.textContent = theme === "dark" ? "☀️ نهاري" : "🌙 ليلي";
  }
}

applyTheme(localStorage.getItem(THEME_KEY) || "light");

themeBtn?.addEventListener("click", () => {
  const next =
    document.documentElement.getAttribute("data-theme") === "dark"
      ? "light"
      : "dark";
  applyTheme(next);
});

// ==========================================================================
// 2. أدوات مساعدة (Helpers)
// ==========================================================================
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
  if (!el) return;
  el.textContent = msg;
  el.className = `status-banner ${isOk ? "ok" : "err"}`;
}

// ==========================================================================
// 3. إعدادات GitHub (Configuration)
// ==========================================================================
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
  loadGitHubFolders();
  loadManagerFolders();
});

// ==========================================================================
// 4. تحميل قائمة المواد الحالية (Manifest & GitHub)
// ==========================================================================
async function loadManifestOptions() {
  try {
    const res = await fetch(`./data/manifest.json?t=${Date.now()}`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const manifest = await res.json();

    const datalist = document.getElementById("subject-slug");
    datalist.innerHTML = `<option value="">-- اختر مجلد المادة --</option>`;

    (manifest.subjects || []).forEach((subject) => {
      const optSub = document.createElement("option");
      optSub.value = subject.id;
      optSub.textContent = `${subject.id} — ${subject.title}`;
      datalist.appendChild(optSub);
    });
  } catch (err) {
    console.warn("لم يتم العثور على manifest.json حالياً:", err);
  }
}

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

// ==========================================================================
// 5. التبديل بين التبويبات (Tabs)
// ==========================================================================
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

// ==========================================================================
// 6. الفورم: إضافة وعرض الأسئلة (Manual Form)
// ==========================================================================
document.getElementById("btn-add-question").addEventListener("click", () => {
  const question = document.getElementById("q-text").value.trim();
  const code = document.getElementById("q-code").value.trim() || null;
  const optInputs = [...document.querySelectorAll(".q-opt")];
  const options = optInputs.map((i) => i.value.trim());
  const correctIndex = parseInt(
    document.querySelector('input[name="correct-opt"]:checked').value,
    10
  );
  const explanation = document.getElementById("q-exp").value.trim();

  if (!question) {
    return showStatus("action-status", "الرجاء كتابة نص السؤال أولاً.", false);
  }
  if (options.some((o) => !o)) {
    return showStatus(
      "action-status",
      "الرجاء تعبئة جميع الخيارات الأربعة.",
      false
    );
  }

  const fileBase = document
    .getElementById("file-name")
    .value.replace(/\.json$/i, "")
    .toUpperCase();
  const id = `${fileBase || "LEC"}-Q${String(formQuestions.length + 1).padStart(
    2,
    "0"
  )}`;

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

// ==========================================================================
// 7. JSON: رفع وفحص وبناء الملف النهائي
// ==========================================================================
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
          `السؤال رقم ${i + 1} ينقصه question أو options أو correctIndex.`
        );
      }
    });
    showStatus(
      "json-check-banner",
      `✅ الملف سليم 100% ويحتوي على ${list.length} سؤال.`,
      true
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
        false
      );
      return null;
    }
    return {
      title:
        title ||
        document.getElementById("file-name").value.replace(/\.json$/i, ""),
      questions: formQuestions,
    };
  }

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

// ==========================================================================
// 8. تحميل JSON محلياً (Download Local)
// ==========================================================================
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
    true
  );
});

// ==========================================================================
// 9. النشر المباشر على GitHub (Publish File)
// ==========================================================================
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
          "أدخل اسم المستودع والـ Token في إعدادات GitHub بالأعلى أولاً."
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
      const checkRes = await fetch(`${apiUrl}?ref=${branch}`, {
        headers,
        cache: "no-store",
      });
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
        true
      );
      loadManagerFolders();
    } catch (err) {
      showStatus("action-status", `❌ ${err.message}`, false);
    }
  });

// ==========================================================================
// 10. إنشاء مجلد مادة جديدة (Create Subject Folder via meta.json)
// ==========================================================================
document
  .getElementById("btn-create-subject")
  .addEventListener("click", async () => {
    try {
      const { owner, repo, branch, token } = getGhConfig();
      if (!owner || !repo || !token) {
        throw new Error(
          "أدخل اسم المستودع والـ Token في إعدادات GitHub بالأعلى أولاً."
        );
      }

      const rawSlug = document
        .getElementById("new-sub-slug")
        .value.trim()
        .toLowerCase();
      const title = document.getElementById("new-sub-title").value.trim();
      const icon = document.getElementById("new-sub-icon").value.trim() || "📘";
      const subtitle =
        document.getElementById("new-sub-subtitle").value.trim() ||
        "اختبارات أتمتة حسب المحاضرات مع نماذج امتحانية";

      if (!rawSlug || !title) {
        throw new Error("الرجاء كتابة اسم المجلد واسم المادة.");
      }
      if (!/^[a-z0-9-_]+$/.test(rawSlug)) {
        throw new Error(
          "اسم المجلد يجب أن يحتوي فقط على أحرف إنكليزية وأرقام وشرطة (- أو _) بدون مسافات."
        );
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

      showStatus(
        "create-sub-status",
        "⏳ جاري إنشاء المجلد على GitHub...",
        true
      );

      const checkRes = await fetch(`${apiUrl}?ref=${branch}`, {
        headers,
        cache: "no-store",
      });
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

      const datalist = document.getElementById("subject-slug");
      const opt = document.createElement("option");
      opt.value = rawSlug;
      opt.textContent = title;
      datalist.appendChild(opt);
      datalist.value = rawSlug;

      document.getElementById("new-sub-slug").value = "";
      document.getElementById("new-sub-title").value = "";

      showStatus(
        "create-sub-status",
        `✅ تم إنشاء المجلد ${rawSlug} بنجاح وتم تحديده بالأسفل! سيظهر بالموقع خلال ~30 ثانية.`,
        true
      );
      loadManagerFolders();
    } catch (err) {
      showStatus("create-sub-status", `❌ ${err.message}`, false);
    }
  });

// ==========================================================================
// 11. إدارة المجلدات والملفات (Git Trees API — Full Tree Rebuild)
// ==========================================================================
const mgrEls = {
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
  status: document.getElementById("mgr-status"),
};

let cachedBlobs = [];

function setMgrStatus(msg, color = "#94a3b8") {
  if (!mgrEls.status) return;
  mgrEls.status.style.color = color;
  mgrEls.status.textContent = msg;
}

async function ghTreeFetch(url, token, options = {}) {
  const res = await fetch(url, {
    cache: "no-store",
    ...options,
    headers: {
      Accept: "application/vnd.github+json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `HTTP ${res.status}`);
  }
  return res.json();
}

async function getFullTree({ owner, repo, branch, token }) {
  const ref = await ghTreeFetch(
    `https://api.github.com/repos/${owner}/${repo}/git/ref/heads/${branch}`,
    token
  );
  const commitSha = ref.object.sha;
  const commit = await ghTreeFetch(
    `https://api.github.com/repos/${owner}/${repo}/git/commits/${commitSha}`,
    token
  );
  const baseTreeSha = commit.tree.sha;
  const treeData = await ghTreeFetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${baseTreeSha}?recursive=1`,
    token
  );
  if (treeData.truncated) {
    throw new Error("شجرة المستودع كبيرة جداً ولا يمكن تعديلها تلقائياً.");
  }
  return { commitSha, baseTreeSha, tree: treeData.tree };
}

async function commitNewTree(cfg, commitSha, items, message) {
  const tree = items.map((item) => ({
    path: item.path,
    mode: item.mode,
    type: item.type,
    sha: item.sha,
  }));

  const newTree = await ghTreeFetch(
    `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/git/trees`,
    cfg.token,
    {
      method: "POST",
      body: JSON.stringify({ tree }),
    }
  );
  const newCommit = await ghTreeFetch(
    `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/git/commits`,
    cfg.token,
    {
      method: "POST",
      body: JSON.stringify({ message, tree: newTree.sha, parents: [commitSha] }),
    }
  );
  await ghTreeFetch(
    `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/git/refs/heads/${cfg.branch}`,
    cfg.token,
    {
      method: "PATCH",
      body: JSON.stringify({ sha: newCommit.sha }),
    }
  );
}

async function loadManagerFolders() {
  if (!mgrEls.folderSelect) return;
  const cfg = getGhConfig();
  if (!cfg.owner || !cfg.repo || !cfg.token) {
    setMgrStatus(
      "أدخل إعدادات GitHub والـ Token أولاً ثم اضغط تحديث.",
      "#f59e0b"
    );
    return;
  }
  try {
    setMgrStatus("⏳ جاري جلب المجلدات...", "#38bdf8");
    const { tree } = await getFullTree(cfg);
    cachedBlobs = tree.filter(
      (item) =>
        item.type === "blob" &&
        item.path.startsWith("data/") &&
        item.path.split("/").length > 2
    );

    const folders = [
      ...new Set(cachedBlobs.map((b) => b.path.split("/")[1])),
    ].sort();

    mgrEls.folderSelect.innerHTML =
      `<option value="">-- اختر مجلداً (${folders.length}) --</option>` +
      folders
        .map(
          (f) =>
            `<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`
        )
        .join("");

    mgrEls.actionsBox.style.display = "none";
    setMgrStatus("✅ تم تحديث القائمة.", "#22c55e");
  } catch (e) {
    setMgrStatus(`❌ خطأ في الجلب: ${e.message}`, "#ef4444");
  }
}

function renderManagerFiles(folder) {
  if (!folder) {
    mgrEls.actionsBox.style.display = "none";
    return;
  }
  const prefix = `data/${folder}/`;
  const files = cachedBlobs.filter((b) => b.path.startsWith(prefix));
  mgrEls.filesCount.textContent = files.length;
  mgrEls.renameInput.value = folder;
  mgrEls.selectAll.checked = false;

  mgrEls.filesList.innerHTML = files
    .map((f) => {
      const rel = f.path.slice(prefix.length);
      return `
        <label style="display: flex; align-items: center; gap: 8px; color: #e2e8f0; cursor: pointer; padding: 4px 6px; border-radius: 4px;">
          <input type="checkbox" class="mgr-file-cb" value="${escapeHtml(f.path)}" />
          <span dir="ltr" style="font-family: monospace; font-size: 0.9rem;">${escapeHtml(rel)}</span>
        </label>`;
    })
    .join("");

  mgrEls.actionsBox.style.display = "block";
  setMgrStatus("");
}

async function deleteSelectedFiles() {
  const cfg = getGhConfig();
  const folder = mgrEls.folderSelect.value;
  const selected = [...document.querySelectorAll(".mgr-file-cb:checked")].map(
    (cb) => cb.value
  );

  if (!selected.length) {
    return setMgrStatus("اختر ملفاً واحداً على الأقل.", "#f59e0b");
  }
  if (
    !confirm(
      `هل أنت متأكد من حذف ${selected.length} ملف(ات) من مجلد ${folder}؟`
    )
  ) {
    return;
  }

  try {
    setMgrStatus("⏳ جاري حذف الملفات...", "#38bdf8");
    const treeInfo = await getFullTree(cfg);
    const selectedSet = new Set(selected);
    const remaining = treeInfo.tree.filter(
      (item) => item.type !== "tree" && !selectedSet.has(item.path)
    );

    await commitNewTree(
      cfg,
      treeInfo.commitSha,
      remaining,
      `Delete ${selected.length} file(s) from data/${folder}`
    );
    await loadManagerFolders();
    if ([...mgrEls.folderSelect.options].some((o) => o.value === folder)) {
      mgrEls.folderSelect.value = folder;
      renderManagerFiles(folder);
    }
    setMgrStatus("✅ تم حذف الملفات المحددة بنجاح (بـ Commit واحد).", "#22c55e");
  } catch (e) {
    setMgrStatus(`❌ فشل الحذف: ${e.message}`, "#ef4444");
  }
}

async function deleteWholeFolder() {
  const cfg = getGhConfig();
  const folder = mgrEls.folderSelect.value;
  if (!folder) return;
  if (
    !confirm(
      `⚠️ تحذير: سيتم حذف المجلد "data/${folder}" بالكامل مع جميع ملفاته!\nهل أنت متأكد؟`
    )
  ) {
    return;
  }

  try {
    setMgrStatus(`⏳ جاري حذف المجلد ${folder}...`, "#38bdf8");
    const treeInfo = await getFullTree(cfg);
    const prefix = `data/${folder}/`;
    const allFiles = treeInfo.tree.filter((item) => item.type !== "tree");
    const remaining = allFiles.filter((item) => !item.path.startsWith(prefix));

    if (remaining.length === allFiles.length) {
      return setMgrStatus("المجلد فارغ أو غير موجود.", "#f59e0b");
    }

    await commitNewTree(
      cfg,
      treeInfo.commitSha,
      remaining,
      `Delete entire folder data/${folder}`
    );
    await loadManagerFolders();
    setMgrStatus(`✅ تم حذف المجلد ${folder} بالكامل بنجاح.`, "#22c55e");
  } catch (e) {
    setMgrStatus(`❌ فشل حذف المجلد: ${e.message}`, "#ef4444");
  }
}

async function renameFolder() {
  const cfg = getGhConfig();
  const oldFolder = mgrEls.folderSelect.value;
  const newFolder = mgrEls.renameInput.value.trim();

  if (!oldFolder || !newFolder || newFolder === oldFolder) return;
  if (!/^[a-zA-Z0-9_-]+$/.test(newFolder)) {
    return setMgrStatus(
      "❌ الاسم يجب أن يحتوي فقط على أحرف إنكليزية وأرقام و - أو _ بدون فراغات.",
      "#ef4444"
    );
  }
  if ([...mgrEls.folderSelect.options].some((o) => o.value === newFolder)) {
    return setMgrStatus("❌ يوجد مجلد بهذا الاسم بالفعل.", "#ef4444");
  }
  if (!confirm(`تغيير اسم المجلد من "${oldFolder}" إلى "${newFolder}"؟`)) return;

  try {
    setMgrStatus("⏳ جاري إعادة تسمية المجلد...", "#38bdf8");
    const treeInfo = await getFullTree(cfg);
    const oldPrefix = `data/${oldFolder}/`;
    const newPrefix = `data/${newFolder}/`;

    const updated = treeInfo.tree
      .filter((item) => item.type !== "tree")
      .map((item) =>
        item.path.startsWith(oldPrefix)
          ? { ...item, path: newPrefix + item.path.slice(oldPrefix.length) }
          : item
      );

    await commitNewTree(
      cfg,
      treeInfo.commitSha,
      updated,
      `Rename folder data/${oldFolder} -> data/${newFolder}`
    );
    await loadManagerFolders();
    mgrEls.folderSelect.value = newFolder;
    renderManagerFiles(newFolder);
    setMgrStatus(`✅ تم تغيير اسم المجلد إلى ${newFolder} بنجاح.`, "#22c55e");
  } catch (e) {
    setMgrStatus(`❌ فشل تعديل الاسم: ${e.message}`, "#ef4444");
  }
}

if (mgrEls.folderSelect) {
  mgrEls.refreshBtn.addEventListener("click", loadManagerFolders);
  mgrEls.folderSelect.addEventListener("change", (e) =>
    renderManagerFiles(e.target.value)
  );
  mgrEls.selectAll.addEventListener("change", (e) => {
    document
      .querySelectorAll(".mgr-file-cb")
      .forEach((cb) => (cb.checked = e.target.checked));
  });
  mgrEls.deleteFilesBtn.addEventListener("click", deleteSelectedFiles);
  mgrEls.deleteFolderBtn.addEventListener("click", deleteWholeFolder);
  mgrEls.renameBtn.addEventListener("click", renameFolder);
}

// ==========================================================================
// 12. التشغيل الأولي عند فتح الصفحة (Init)
// ==========================================================================
loadManifestOptions().then(loadGitHubFolders);
if (getGhConfig().token) loadManagerFolders();