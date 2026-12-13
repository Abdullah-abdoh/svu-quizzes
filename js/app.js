const STORAGE_MISTAKES_KEY = "quiz_platform_mistakes_v2";
const STORAGE_SCORES_KEY = "quiz_platform_best_scores_v2";
const ARABIC_LETTERS = ["أ", "ب", "ج", "د", "هـ", "و"];

const state = {
  manifest: null,
  currentSubject: null,
  cache: {},
  mistakesBySubject: JSON.parse(localStorage.getItem(STORAGE_MISTAKES_KEY) || "{}"),
  scoresBySubject: JSON.parse(localStorage.getItem(STORAGE_SCORES_KEY) || "{}"),
  currentQuiz: null,
  lastQuizConfig: null,
  lastResults: []
};

const views = {
  subjects: document.getElementById("subjects-view"),
  home: document.getElementById("home-view"),
  quiz: document.getElementById("quiz-view"),
  result: document.getElementById("result-view")
};

function escapeHtml(str) {
  if (typeof str !== "string") return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getSubjectMistakes(subjectId) {
  return new Set(state.mistakesBySubject[subjectId] || []);
}

function saveSubjectMistakes(subjectId, mistakeSet) {
  state.mistakesBySubject[subjectId] = [...mistakeSet];
  localStorage.setItem(STORAGE_MISTAKES_KEY, JSON.stringify(state.mistakesBySubject));
}

function saveBestScore(subjectId, lectureId, percent) {
  if (!state.scoresBySubject[subjectId]) state.scoresBySubject[subjectId] = {};
  const prev = state.scoresBySubject[subjectId][lectureId] || 0;
  if (percent > prev) {
    state.scoresBySubject[subjectId][lectureId] = percent;
    localStorage.setItem(STORAGE_SCORES_KEY, JSON.stringify(state.scoresBySubject));
  }
}

function showView(name) {
  Object.values(views).forEach((v) => v.classList.remove("active"));
  views[name].classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function init() {
  try {
    const res = await fetch(`./data/manifest.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error("تعذر تحميل manifest.json");
    state.manifest = await res.json();
    renderSubjectsView();
  } catch (err) {
    document.getElementById("site-title").textContent = "تعذر تحميل بيانات المنصة";
    document.getElementById("site-subtitle").textContent =
      "إذا كنت تجرب محلياً، شغّل أولاً: node scripts/generate-manifest.js ثم افتح المشروع عبر Live Server.";
    console.error(err);
  }
}

function renderSubjectsView() {
  const { manifest } = state;
  document.getElementById("site-title").textContent = manifest.siteTitle;
  document.getElementById("site-subtitle").textContent = manifest.siteSubtitle;

  const totalQuestions = manifest.subjects.reduce((sum, s) => sum + (s.totalQuestions || 0), 0);
  document.getElementById("global-subjects").textContent = manifest.subjects.length;
  document.getElementById("global-questions").textContent = totalQuestions;

  const grid = document.getElementById("subjects-grid");
  grid.innerHTML = "";

  if (manifest.subjects.length === 0) {
    grid.innerHTML = `<div class="card"><p>لا توجد مواد مضافة بعد داخل مجلد data.</p></div>`;
    return;
  }

  manifest.subjects.forEach((subject) => {
    const mistakesCount = getSubjectMistakes(subject.id).size;
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div>
        <div class="subject-card-icon">${escapeHtml(subject.icon || "📘")}</div>
        <h3>${escapeHtml(subject.title)}</h3>
        <p class="subject-desc">${escapeHtml(subject.subtitle || "")}</p>
        <div class="card-meta" style="margin-top:12px;">
          <span>${subject.lecturesCount} محاضرة</span>
          <span>${subject.totalQuestions} سؤال</span>
        </div>
        ${
          mistakesCount > 0
            ? `<div class="card-meta" style="margin-top:4px; color: var(--danger);">أخطاء محفوظة: ${mistakesCount}</div>`
            : ""
        }
      </div>
      <button class="btn btn-primary" ${subject.totalQuestions === 0 ? "disabled" : ""}>
        ${subject.totalQuestions === 0 ? "لا توجد أسئلة بعد" : "الدخول إلى المادة"}
      </button>
    `;

    card.querySelector("button").addEventListener("click", () => openSubject(subject));
    grid.appendChild(card);
  });
}

async function openSubject(subject) {
  state.currentSubject = subject;
  document.getElementById("course-title").textContent = `${subject.icon || ""} ${subject.title}`;
  document.getElementById("course-subtitle").textContent = subject.subtitle || "";

  showView("home");

  if (!state.cache[subject.id]) {
    document.getElementById("subject-loading").style.display = "block";
    document.getElementById("subject-content").style.display = "none";

    const lecturesData = {};
    const allQuestionsMap = new Map();

    const promises = subject.lectures.map(async (lec) => {
      const res = await fetch(`${lec.file}?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`فشل تحميل ${lec.file}`);
      const raw = await res.json();
      const rawList = Array.isArray(raw) ? raw : raw.questions || [];

      const normalized = rawList.map((q, idx) => ({
        ...q,
        id:
          q.id !== undefined && q.id !== null && String(q.id).trim() !== ""
            ? String(q.id)
            : `${subject.id}-${lec.id}-Q${idx + 1}`,
        lectureLabel: q.lecture ? `محاضرة ${q.lecture}` : lec.title
      }));

      return { lecId: lec.id, questions: normalized };
    });

    const settled = await Promise.allSettled(promises);
    settled.forEach((result) => {
      if (result.status === "fulfilled") {
        const { lecId, questions } = result.value;
        const uniqueQuestions = questions.map((q) => {
          const finalId = allQuestionsMap.has(q.id) ? `${lecId}-${q.id}` : q.id;
          return { ...q, id: finalId };
        });
        lecturesData[lecId] = uniqueQuestions;
        uniqueQuestions.forEach((q) => allQuestionsMap.set(q.id, q));
      }
    });

    let exams = [];
    if (subject.examsFile) {
      try {
        const examsRes = await fetch(`${subject.examsFile}?t=${Date.now()}`, { cache: "no-store" });
        if (examsRes.ok) exams = await examsRes.json();
      } catch {
        exams = [];
      }
    }

    state.cache[subject.id] = { lecturesData, allQuestionsMap, exams };
    document.getElementById("subject-loading").style.display = "none";
    document.getElementById("subject-content").style.display = "block";
  }

  renderSubjectHome();
}

function renderSubjectHome() {
  const subject = state.currentSubject;
  const { lecturesData, allQuestionsMap, exams } = state.cache[subject.id];

  const validMistakes = new Set(
    [...getSubjectMistakes(subject.id)].filter((id) => allQuestionsMap.has(id))
  );
  saveSubjectMistakes(subject.id, validMistakes);

  document.getElementById("stat-total").textContent = allQuestionsMap.size;
  document.getElementById("stat-lectures").textContent = subject.lectures.length;
  document.getElementById("stat-mistakes").textContent = validMistakes.size;
  document.getElementById("mistakes-btn-count").textContent = validMistakes.size;

  document.getElementById("btn-review-mistakes").disabled = validMistakes.size === 0;

  const btnRandomExam = document.getElementById("btn-random-exam");
  const examCount = Math.min(subject.randomExamCount || 50, allQuestionsMap.size);
  btnRandomExam.textContent = `🎯 امتحان شامل عشوائي (${examCount} سؤال)`;
  btnRandomExam.disabled = allQuestionsMap.size === 0;

  const lecturesGrid = document.getElementById("lectures-grid");
  lecturesGrid.innerHTML = "";
  const subjectScores = state.scoresBySubject[subject.id] || {};

  subject.lectures.forEach((lec) => {
    const questions = lecturesData[lec.id] || [];
    const best = subjectScores[lec.id];
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div>
        <h3>${escapeHtml(lec.title)}</h3>
        <div class="card-meta" style="margin-top:8px;">
          <span>عدد الأسئلة: ${questions.length}</span>
          ${best !== undefined ? `<span class="best-score">أعلى علامة: ${best}%</span>` : ""}
        </div>
      </div>
      <button class="btn btn-primary" ${questions.length === 0 ? "disabled" : ""}>
        ${questions.length === 0 ? "فارغ" : "ابدأ اختبار المحاضرة"}
      </button>
    `;

    card.querySelector("button").addEventListener("click", () => {
      startQuiz({
        title: lec.title,
        mode: "lecture",
        lectureId: lec.id,
        rawQuestions: questions
      });
    });

    lecturesGrid.appendChild(card);
  });

  const examsSection = document.getElementById("exams-section");
  const examsGrid = document.getElementById("exams-grid");
  if (exams.length > 0) {
    examsSection.style.display = "block";
    examsGrid.innerHTML = "";

    exams.forEach((exam) => {
      const resolvedQuestions = (exam.questionIds || [])
        .map((id) => allQuestionsMap.get(String(id)))
        .filter(Boolean);

      const card = document.createElement("div");
      card.className = "card";
      card.innerHTML = `
        <div>
          <h3>${escapeHtml(exam.title)}</h3>
          <div class="card-meta" style="margin-top:8px;">
            <span>عدد الأسئلة: ${resolvedQuestions.length}</span>
            <span>المدة: ${exam.durationMinutes || subject.examDurationMinutes || 60} دقيقة</span>
          </div>
        </div>
        <button class="btn btn-outline" ${resolvedQuestions.length === 0 ? "disabled" : ""}>
          بدء النموذج الامتحاني
        </button>
      `;

      card.querySelector("button").addEventListener("click", () => {
        startQuiz({
          title: exam.title,
          mode: "exam",
          durationMinutes: exam.durationMinutes || subject.examDurationMinutes || 60,
          rawQuestions: resolvedQuestions
        });
      });

      examsGrid.appendChild(card);
    });
  } else {
    examsSection.style.display = "none";
  }
}

function startQuiz(config) {
  stopTimer();
  state.lastQuizConfig = config;

  const shouldShuffleQuestions =
    config.mode === "exam" || document.getElementById("toggle-shuffle-questions").checked;

  let prepared = config.rawQuestions.map((q) => {
    const mappedOptions = q.options.map((text, idx) => ({
      text,
      isCorrect: idx === q.correctIndex
    }));
    return { ...q, shuffledOptions: shuffleArray(mappedOptions) };
  });

  if (shouldShuffleQuestions) {
    prepared = shuffleArray(prepared);
  }

  state.currentQuiz = {
    subjectId: state.currentSubject.id,
    title: config.title,
    mode: config.mode,
    lectureId: config.lectureId || null,
    questions: prepared,
    currentIndex: 0,
    answers: {},
    timerInterval: null,
    secondsLeft: (config.durationMinutes || 60) * 60
  };

  document.getElementById("quiz-title").textContent = config.title;
  const badge = document.getElementById("quiz-mode-badge");
  const timerEl = document.getElementById("quiz-timer");

  if (config.mode === "exam") {
    badge.textContent = "وضع امتحاني (النتيجة في النهاية)";
    timerEl.style.display = "block";
    startTimer();
  } else if (config.mode === "mistakes") {
    badge.textContent = "مراجعة الأخطاء (تصحيح فوري)";
    timerEl.style.display = "none";
  } else {
    badge.textContent = "اختبار محاضرة (تصحيح فوري مع تعليل)";
    timerEl.style.display = "none";
  }

  showView("quiz");
  renderQuestion();
}

function startTimer() {
  const timerEl = document.getElementById("quiz-timer");
  const updateDisplay = () => {
    const mins = Math.floor(state.currentQuiz.secondsLeft / 60);
    const secs = state.currentQuiz.secondsLeft % 60;
    timerEl.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    timerEl.classList.toggle("danger", state.currentQuiz.secondsLeft <= 300);
  };

  updateDisplay();
  state.currentQuiz.timerInterval = setInterval(() => {
    state.currentQuiz.secondsLeft--;
    updateDisplay();
    if (state.currentQuiz.secondsLeft <= 0) {
      stopTimer();
      alert("انتهى وقت الامتحان! سيتم عرض النتيجة الآن.");
      finishQuiz();
    }
  }, 1000);
}

function stopTimer() {
  if (state.currentQuiz && state.currentQuiz.timerInterval) {
    clearInterval(state.currentQuiz.timerInterval);
    state.currentQuiz.timerInterval = null;
  }
}

function renderQuestion() {
  const quiz = state.currentQuiz;
  const q = quiz.questions[quiz.currentIndex];
  const chosenIdx = quiz.answers[q.id];
  const isInstantMode = quiz.mode !== "exam";
  const isLocked = isInstantMode && chosenIdx !== undefined;

  const total = quiz.questions.length;
  const answeredCount = Object.keys(quiz.answers).length;
  document.getElementById("progress-text").textContent = `السؤال ${quiz.currentIndex + 1} من ${total}`;
  document.getElementById("answered-count").textContent = `تمت الإجابة: ${answeredCount}`;
  document.getElementById("progress-fill").style.width = `${((quiz.currentIndex + 1) / total) * 100}%`;

  document.getElementById("question-id-tag").textContent = q.id;
  document.getElementById("question-lec-tag").textContent = q.lectureLabel || "";
  document.getElementById("question-text").textContent = q.question;

  const codeEl = document.getElementById("question-code");
  if (q.code) {
    codeEl.style.display = "block";
    codeEl.querySelector("code").textContent = q.code;
  } else {
    codeEl.style.display = "none";
  }

  const optionsList = document.getElementById("options-list");
  optionsList.innerHTML = "";

  q.shuffledOptions.forEach((opt, idx) => {
    const btn = document.createElement("button");
    btn.className = "option-btn";
    btn.disabled = isLocked;

    if (isLocked) {
      if (opt.isCorrect) btn.classList.add("correct");
      else if (idx === chosenIdx) btn.classList.add("wrong");
    } else if (idx === chosenIdx) {
      btn.classList.add("selected");
    }

    btn.innerHTML = `
      <span class="option-letter">${ARABIC_LETTERS[idx] || idx + 1}</span>
      <span>${escapeHtml(opt.text)}</span>
    `;

    btn.addEventListener("click", () => handleAnswer(q, idx));
    optionsList.appendChild(btn);
  });

  const feedbackBox = document.getElementById("instant-feedback");
  if (isLocked) {
    const isCorrect = q.shuffledOptions[chosenIdx].isCorrect;
    feedbackBox.style.display = "block";
    feedbackBox.className = `explanation-box ${isCorrect ? "is-correct" : "is-wrong"}`;
    document.getElementById("feedback-status").textContent = isCorrect
      ? "✅ إجابة صحيحة!"
      : "❌ إجابة خاطئة!";
    document.getElementById("feedback-text").textContent = q.explanation || "لا يوجد تعليل مضاف.";
  } else {
    feedbackBox.style.display = "none";
  }

  document.getElementById("btn-prev").disabled = quiz.currentIndex === 0;
  document.getElementById("btn-next").disabled = quiz.currentIndex === total - 1;
  renderPalette();
}

function handleAnswer(q, chosenIdx) {
  const quiz = state.currentQuiz;
  quiz.answers[q.id] = chosenIdx;

  if (quiz.mode !== "exam") {
    const mistakes = getSubjectMistakes(quiz.subjectId);
    if (q.shuffledOptions[chosenIdx].isCorrect) mistakes.delete(q.id);
    else mistakes.add(q.id);
    saveSubjectMistakes(quiz.subjectId, mistakes);
  }

  renderQuestion();
}

function renderPalette() {
  const quiz = state.currentQuiz;
  const palette = document.getElementById("question-palette");
  palette.innerHTML = "";

  quiz.questions.forEach((q, idx) => {
    const dot = document.createElement("button");
    dot.className = "palette-dot";
    dot.textContent = idx + 1;

    if (idx === quiz.currentIndex) dot.classList.add("current");

    const ans = quiz.answers[q.id];
    if (ans !== undefined) {
      if (quiz.mode === "exam") {
        dot.classList.add("answered");
      } else {
        dot.classList.add(q.shuffledOptions[ans].isCorrect ? "correct" : "wrong");
      }
    }

    dot.addEventListener("click", () => {
      quiz.currentIndex = idx;
      renderQuestion();
    });
    palette.appendChild(dot);
  });
}

function finishQuiz() {
  stopTimer();
  const quiz = state.currentQuiz;
  const mistakes = getSubjectMistakes(quiz.subjectId);

  let correctCount = 0;
  let wrongCount = 0;
  let skippedCount = 0;

  state.lastResults = quiz.questions.map((q, index) => {
    const chosenIdx = quiz.answers[q.id];
    const correctOption = q.shuffledOptions.find((o) => o.isCorrect);

    let status = "skipped";
    let chosenText = null;

    if (chosenIdx !== undefined) {
      const chosenOption = q.shuffledOptions[chosenIdx];
      chosenText = chosenOption.text;
      if (chosenOption.isCorrect) {
        status = "correct";
        correctCount++;
        mistakes.delete(q.id);
      } else {
        status = "wrong";
        wrongCount++;
        mistakes.add(q.id);
      }
    } else {
      skippedCount++;
      mistakes.add(q.id);
    }

    return {
      number: index + 1,
      question: q,
      status,
      chosenText,
      correctText: correctOption ? correctOption.text : ""
    };
  });

  saveSubjectMistakes(quiz.subjectId, mistakes);

  const percent = Math.round((correctCount / quiz.questions.length) * 100);
  if (quiz.mode === "lecture" && quiz.lectureId !== null) {
    saveBestScore(quiz.subjectId, quiz.lectureId, percent);
  }

  document.getElementById("result-title").textContent = `نتيجة: ${quiz.title}`;
  const circle = document.getElementById("result-score-circle");
  circle.textContent = `${percent}%`;
  circle.className = `score-circle ${percent >= 60 ? "pass" : "fail"}`;

  document.getElementById("res-correct").textContent = correctCount;
  document.getElementById("res-wrong").textContent = wrongCount;
  document.getElementById("res-skipped").textContent = skippedCount;

  document.querySelectorAll(".filter-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.filter === "all");
  });
  renderReviewList("all");
  showView("result");
}

function renderReviewList(filter) {
  const container = document.getElementById("review-list");
  container.innerHTML = "";

  const filtered = state.lastResults.filter((item) => {
    if (filter === "wrong") return item.status === "wrong" || item.status === "skipped";
    if (filter === "correct") return item.status === "correct";
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="card"><p>لا توجد أسئلة ضمن هذا الفلتر 🎉</p></div>`;
    return;
  }

  filtered.forEach((item) => {
    const statusLabel =
      item.status === "correct"
        ? "✅ صحيح"
        : item.status === "wrong"
        ? "❌ خطأ"
        : "⚠️ لم تتم الإجابة";

    const div = document.createElement("div");
    div.className = `review-item status-${item.status}`;
    div.innerHTML = `
      <div class="question-meta">
        <span class="meta-tag">سؤال ${item.number}</span>
        <span class="meta-tag">${escapeHtml(item.question.id)}</span>
        <span class="meta-tag">${statusLabel}</span>
      </div>
      <h4 style="margin-bottom:8px;">${escapeHtml(item.question.question)}</h4>
      ${
        item.question.code
          ? `<pre class="code-block" dir="ltr"><code>${escapeHtml(item.question.code)}</code></pre>`
          : ""
      }
      <div class="review-answers">
        ${
          item.chosenText
            ? `<p><strong>إجابتك:</strong> ${escapeHtml(item.chosenText)}</p>`
            : `<p><strong>إجابتك:</strong> <em>تركت السؤال فارغاً</em></p>`
        }
        <p style="color: var(--success);"><strong>الإجابة الصحيحة:</strong> ${escapeHtml(item.correctText)}</p>
      </div>
      <div class="review-explanation">
        <strong>التعليل:</strong> ${escapeHtml(item.question.explanation || "لا يوجد تعليل.")}
      </div>
    `;
    container.appendChild(div);
  });
}

document.getElementById("btn-back-subjects").addEventListener("click", () => {
  renderSubjectsView();
  showView("subjects");
});

document.getElementById("btn-random-exam").addEventListener("click", () => {
  const subject = state.currentSubject;
  const all = [...state.cache[subject.id].allQuestionsMap.values()];
  const count = Math.min(subject.randomExamCount || 50, all.length);
  const picked = shuffleArray(all).slice(0, count);

  startQuiz({
    title: `امتحان شامل عشوائي (${count} سؤال)`,
    mode: "exam",
    durationMinutes: subject.examDurationMinutes || 60,
    rawQuestions: picked
  });
});

document.getElementById("btn-review-mistakes").addEventListener("click", () => {
  const subject = state.currentSubject;
  const allMap = state.cache[subject.id].allQuestionsMap;
  const mistakeQuestions = [...getSubjectMistakes(subject.id)]
    .map((id) => allMap.get(id))
    .filter(Boolean);

  if (mistakeQuestions.length === 0) return;

  startQuiz({
    title: `مراجعة أخطائي (${mistakeQuestions.length} سؤال)`,
    mode: "mistakes",
    rawQuestions: mistakeQuestions
  });
});

document.getElementById("btn-prev").addEventListener("click", () => {
  if (state.currentQuiz.currentIndex > 0) {
    state.currentQuiz.currentIndex--;
    renderQuestion();
  }
});

document.getElementById("btn-next").addEventListener("click", () => {
  if (state.currentQuiz.currentIndex < state.currentQuiz.questions.length - 1) {
    state.currentQuiz.currentIndex++;
    renderQuestion();
  }
});

document.getElementById("btn-finish").addEventListener("click", () => {
  const quiz = state.currentQuiz;
  const unanswered = quiz.questions.length - Object.keys(quiz.answers).length;
  if (unanswered > 0 && !confirm(`لسا في ${unanswered} سؤال بدون إجابة. متأكد بدك تنهي الاختبار؟`)) {
    return;
  }
  finishQuiz();
});

document.getElementById("btn-exit-quiz").addEventListener("click", () => {
  if (confirm("بدك تطلع من الاختبار الحالي؟")) {
    stopTimer();
    renderSubjectHome();
    showView("home");
  }
});

document.getElementById("btn-retry-quiz").addEventListener("click", () => {
  if (state.lastQuizConfig) startQuiz(state.lastQuizConfig);
});

document.getElementById("btn-back-home").addEventListener("click", () => {
  renderSubjectHome();
  showView("home");
});

document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    renderReviewList(btn.dataset.filter);
  });
});

init();

// === الوضع الليلي + اختصارات الكيبورد + حركة تبديل الأسئلة ===
(function setupUXEnhancements() {
  const THEME_KEY = "quiz_platform_theme";
  const themeBtn = document.getElementById("btn-theme-toggle");

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
    if (themeBtn) themeBtn.textContent = theme === "dark" ? "☀️ نهاري" : "🌙 ليلي";
  }

  applyTheme(localStorage.getItem(THEME_KEY) || "light");

  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme");
      applyTheme(current === "dark" ? "light" : "dark");
    });
  }

  // حركة ناعمة عند تغيّر السؤال
  const qTextEl = document.getElementById("question-text");
  const qCardEl = document.querySelector(".question-card");
  if (qTextEl && qCardEl) {
    const observer = new MutationObserver(() => {
      qCardEl.classList.remove("swap-anim");
      void qCardEl.offsetWidth;
      qCardEl.classList.add("swap-anim");
    });
    observer.observe(qTextEl, { childList: true, characterData: true, subtree: true });
  }

  // اختصارات الكيبورد أثناء الاختبار (أرقام 1-6 للخيارات والأسهم للتنقل)
  document.addEventListener("keydown", (e) => {
    const quizActive = document.getElementById("quiz-view")?.classList.contains("active");
    if (!quizActive) return;

    const num = parseInt(e.key, 10);
    if (num >= 1 && num <= 6) {
      const btns = document.querySelectorAll("#options-list .option-btn");
      if (btns[num - 1] && !btns[num - 1].disabled) btns[num - 1].click();
    } else if (e.key === "ArrowLeft") {
      document.getElementById("btn-next")?.click();
    } else if (e.key === "ArrowRight") {
      document.getElementById("btn-prev")?.click();
    }
  });
})();