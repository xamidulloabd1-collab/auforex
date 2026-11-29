/**
 * Timed quiz rules shared by the API, the pages and the tests (no I/O here).
 *
 * The browser never receives `correctIndex`: an attempt stores a layout — the shown order of the
 * questions and, for every question, the shown order of its options — and the client answers with the
 * *shown* option position. The server maps it back to the original option and grades from its own copy.
 */

export type LayoutItem = { q: string; o: number[] };
export type Layout = LayoutItem[];
/** Saved answers: questionId → original option index */
export type Answers = Record<string, number>;

export type QuizQuestion = { id: string; options: string[]; correctIndex: number };

/** Seconds after the deadline in which a request that left the browser in time is still accepted. */
export const GRACE_SECONDS = 3;

/** Fisher–Yates with an injectable random source (crypto in production, seeded in tests). */
export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** A random order of the questions and of the options inside every question. */
export function buildLayout(questions: readonly { id: string; options: readonly string[] }[], random: () => number): Layout {
  return shuffled(questions, random).map((q) => ({
    q: q.id,
    o: shuffled(
      q.options.map((_, i) => i),
      random,
    ),
  }));
}

/** Cryptographically strong random in [0, 1) for server-side shuffling. */
export function cryptoRandom(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0]! / 2 ** 32;
}

export function parseLayout(value: unknown): Layout {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (it): it is LayoutItem =>
      !!it && typeof it === "object" && typeof (it as LayoutItem).q === "string" && Array.isArray((it as LayoutItem).o) && (it as LayoutItem).o.every((n) => Number.isInteger(n) && n >= 0),
  );
}

export function parseAnswers(value: unknown): Answers {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Answers = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === "number" && Number.isInteger(v) && v >= 0) out[k] = v;
  }
  return out;
}

/** Original option index for a shown position, or null when the question/position is not in this attempt. */
export function originalOption(layout: Layout, questionId: string, shownIndex: number): number | null {
  const item = layout.find((it) => it.q === questionId);
  if (!item || !Number.isInteger(shownIndex) || shownIndex < 0 || shownIndex >= item.o.length) return null;
  return item.o[shownIndex]!;
}

/** Shown position of a saved (original) answer, for restoring the page after a reload. */
export function shownOption(layout: Layout, questionId: string, original: number | undefined): number | null {
  if (original === undefined) return null;
  const item = layout.find((it) => it.q === questionId);
  const i = item ? item.o.indexOf(original) : -1;
  return i >= 0 ? i : null;
}

export type Grade = {
  total: number;
  correct: number;
  answered: number;
  /** Score on the challenge's scale (maxScore; 100 = percent) */
  score: number;
  percent: number;
  passed: boolean;
  /** XP this attempt would earn (0 when not passed); whether it is paid out is decided by the XP ledger */
  xp: number;
};

/**
 * Grades an attempt from the server's questions and the saved answers.
 * Passing: correct / total ≥ passingScore / maxScore (exact integer comparison, no rounding):
 * with maxScore 100 and passingScore 70, 21 of 30 passes and 20 of 30 does not.
 */
export function gradeAttempt(
  questions: readonly QuizQuestion[],
  answers: Answers,
  rules: { maxScore: number; passingScore: number | null; xpPerCorrect: number },
): Grade {
  const total = questions.length;
  let correct = 0;
  let answered = 0;
  for (const q of questions) {
    const a = answers[q.id];
    if (a === undefined) continue;
    answered++;
    if (a === q.correctIndex) correct++;
  }
  const score = total ? Math.round((correct * rules.maxScore) / total) : 0;
  const percent = total ? Math.round((correct * 100) / total) : 0;
  const passed = total > 0 && (rules.passingScore == null ? true : correct * rules.maxScore >= rules.passingScore * total);
  return { total, correct, answered, score, percent, passed, xp: passed ? correct * Math.max(0, rules.xpPerCorrect) : 0 };
}

/** Seconds left on the server clock (never negative). */
export function secondsLeft(expiresAt: Date, now = new Date()): number {
  return Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / 1000));
}

/** True once the deadline plus the grace period has passed. */
export function isExpired(expiresAt: Date, now = new Date()): boolean {
  return now.getTime() > expiresAt.getTime() + GRACE_SECONDS * 1000;
}

/** "12:05" style duration for the results page. */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}
