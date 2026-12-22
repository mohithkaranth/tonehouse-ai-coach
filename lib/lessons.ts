import fs from "fs";
import path from "path";
import { pathToFileURL } from "node:url";

const lessonsDir = path.join(process.cwd(), "data", "lessons");

export type Lesson = {
  id: string;
  instrument?: string;
  order?: number;
  title: string;
  summary?: string;
  keyPoints?: string[];
  commonMistakes?: string[];
  practiceDrill?: string[];
};

function parseLessonNumber(id: string): number | null {
  // lesson-001 -> 1, lesson-12 -> 12
  const m = String(id).match(/(\d+)/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

// Only enumerated regular lesson files are eligible; reject directories,
// symlinks and path separators rather than resolving caller-supplied paths.
const lessonName = /^lesson-\d+\.json$/;
function lessonFiles() {
  if (!fs.existsSync(lessonsDir)) return [];
  return fs.readdirSync(lessonsDir, { withFileTypes: true })
    .filter(entry => entry.isFile() && lessonName.test(entry.name))
    .map(entry => entry.name);
}
function readLessonFile(name: string): Lesson {
  if (!lessonName.test(name)) throw new Error("Invalid lesson file.");
  const base = pathToFileURL(lessonsDir + path.sep);
  return JSON.parse(fs.readFileSync(new URL(encodeURIComponent(name), base), "utf-8"));
}
export function getLesson(id: string): Lesson {
  if (!/^lesson-\d+$/.test(id)) throw new Error("Invalid lesson identifier.");
  const name = `${id}.json`;
  if (!lessonFiles().includes(name)) throw new Error("Lesson not found.");
  return readLessonFile(name);
}

export function listLessons(): Lesson[] {
  const lessons = lessonFiles().map(readLessonFile);

  lessons.sort((a, b) => {
    // 1) order (if present)
    const ao = typeof a.order === "number" ? a.order : null;
    const bo = typeof b.order === "number" ? b.order : null;
    if (ao !== null && bo !== null && ao !== bo) return ao - bo;
    if (ao !== null && bo === null) return -1;
    if (ao === null && bo !== null) return 1;

    // 2) numeric part from id (lesson-001)
    const an = parseLessonNumber(a.id);
    const bn = parseLessonNumber(b.id);
    if (an !== null && bn !== null && an !== bn) return an - bn;
    if (an !== null && bn === null) return -1;
    if (an === null && bn !== null) return 1;

    // 3) fallback string sort
    return String(a.id).localeCompare(String(b.id));
  });

  return lessons;
}

export function listLessonsByInstrument(instrument: string): Lesson[] {
  return listLessons().filter(
    (l) => (l.instrument || "").toLowerCase() === instrument.toLowerCase()
  );
}

export function getPrevNextLessonId(currentLessonId: string): {
  prevId: string | null;
  nextId: string | null;
} {
  const lessons = listLessons();
  const idx = lessons.findIndex((l) => l.id === currentLessonId);

  if (idx === -1) return { prevId: null, nextId: null };

  return {
    prevId: idx > 0 ? lessons[idx - 1].id : null,
    nextId: idx < lessons.length - 1 ? lessons[idx + 1].id : null,
  };
}
