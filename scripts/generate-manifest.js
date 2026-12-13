const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "data");
const OUTPUT_FILE = path.join(DATA_DIR, "manifest.json");

function naturalSort(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function prettifyName(filename) {
  return filename
    .replace(/\.json$/i, "")
    .replace(/[-_]+/g, " ")
    .trim();
}

function buildManifest() {
  if (!fs.existsSync(DATA_DIR)) {
    throw new Error("مجلد data غير موجود!");
  }

  const entries = fs.readdirSync(DATA_DIR, { withFileTypes: true });
  const subjectDirs = entries
    .filter((d) => d.isDirectory() && !d.name.startsWith("."))
    .map((d) => d.name)
    .sort(naturalSort);

  const subjects = [];

  for (const dirName of subjectDirs) {
    const subjectPath = path.join(DATA_DIR, dirName);
    const files = fs
      .readdirSync(subjectPath)
      .filter((f) => f.endsWith(".json") && !f.startsWith("."))
      .sort(naturalSort);

    let meta = {
      title: prettifyName(dirName),
      subtitle: "اختبارات أتمتة حسب المحاضرات مع نماذج امتحانية",
      icon: "📘",
      randomExamCount: 50,
      examDurationMinutes: 60
    };

    const metaPath = path.join(subjectPath, "meta.json");
    if (fs.existsSync(metaPath)) {
      try {
        const parsedMeta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
        meta = { ...meta, ...parsedMeta };
      } catch (e) {
        console.warn(`تحذير: تعذر قراءة ${metaPath}:`, e.message);
      }
    }

    let examsFile = null;
    let examsCount = 0;
    const examsPath = path.join(subjectPath, "exams.json");
    if (fs.existsSync(examsPath)) {
      try {
        const parsedExams = JSON.parse(fs.readFileSync(examsPath, "utf8"));
        if (Array.isArray(parsedExams) && parsedExams.length > 0) {
          examsFile = `./data/${dirName}/exams.json`;
          examsCount = parsedExams.length;
        }
      } catch (e) {
        console.warn(`تحذير: تعذر قراءة ${examsPath}:`, e.message);
      }
    }

    const lectures = [];
    let totalQuestions = 0;

    for (const file of files) {
      if (file === "meta.json" || file === "exams.json") continue;

      const filePath = path.join(subjectPath, file);
      try {
        const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
        const questions = Array.isArray(raw) ? raw : raw.questions || [];
        const lecId = file.replace(/\.json$/i, "");
        const lecTitle = !Array.isArray(raw) && raw.title ? raw.title : prettifyName(file);

        lectures.push({
          id: lecId,
          title: lecTitle,
          file: `./data/${dirName}/${file}`,
          questionCount: questions.length
        });

        totalQuestions += questions.length;
      } catch (e) {
        console.warn(`تحذير: تم تخطي الملف ${filePath} بسبب خطأ JSON:`, e.message);
      }
    }

    subjects.push({
      id: dirName,
      title: meta.title,
      subtitle: meta.subtitle,
      icon: meta.icon,
      randomExamCount: meta.randomExamCount,
      examDurationMinutes: meta.examDurationMinutes,
      totalQuestions,
      lecturesCount: lectures.length,
      examsFile,
      examsCount,
      lectures
    });
  }

  const manifest = {
    siteTitle: "منصة اختبارات الأتمتة الشاملة",
    siteSubtitle: "اختر المادة لبدء اختبارات المحاضرات أو النماذج الامتحانية مع التعاليل",
    generatedAt: new Date().toISOString(),
    subjects
  };

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(manifest, null, 2), "utf8");
  console.log(`✅ تم توليد manifest.json بنجاح: ${subjects.length} مادة.`);
}

buildManifest();