import { describe, expect, it } from "vitest";
import {
  buildLayout,
  formatDuration,
  gradeAttempt,
  isExpired,
  originalOption,
  parseAnswers,
  parseLayout,
  secondsLeft,
  shownOption,
  shuffled,
  GRACE_SECONDS,
} from "@/lib/challenges/quiz-engine";

/** Deterministic random for the tests (mulberry32). */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const questions = Array.from({ length: 30 }, (_, i) => ({ id: `q${i + 1}`, options: ["A", "B", "C", "D"], correctIndex: i % 4 }));
const rules = { maxScore: 100, passingScore: 70, xpPerCorrect: 10 };
const answersWithCorrect = (n: number) => Object.fromEntries(questions.map((q, i) => [q.id, i < n ? q.correctIndex : (q.correctIndex + 1) % 4]));

describe("timed quiz: random order", () => {
  it("shuffles every question and option exactly once (a permutation)", () => {
    const layout = buildLayout(questions, seeded(7));
    expect(layout.map((l) => l.q).sort()).toEqual(questions.map((q) => q.id).sort());
    for (const l of layout) expect([...l.o].sort()).toEqual([0, 1, 2, 3]);
  });

  it("gives different participants different orders", () => {
    const a = buildLayout(questions, seeded(1)).map((l) => l.q).join();
    const b = buildLayout(questions, seeded(2)).map((l) => l.q).join();
    expect(a).not.toBe(b);
    expect(shuffled([1, 2, 3], seeded(3))).toHaveLength(3);
  });

  it("maps the shown option back to the original one and back again", () => {
    const layout = [{ q: "q1", o: [2, 0, 3, 1] }];
    expect(originalOption(layout, "q1", 0)).toBe(2);
    expect(originalOption(layout, "q1", 3)).toBe(1);
    expect(shownOption(layout, "q1", 2)).toBe(0);
    expect(shownOption(layout, "q1", undefined)).toBeNull();
    // Out of range or foreign questions are rejected
    expect(originalOption(layout, "q1", 4)).toBeNull();
    expect(originalOption(layout, "q1", -1)).toBeNull();
    expect(originalOption(layout, "q9", 0)).toBeNull();
  });

  it("parses only well-formed stored data", () => {
    expect(parseLayout([{ q: "a", o: [1, 0] }, { q: 5 }, null, { q: "b", o: [-1] }])).toEqual([{ q: "a", o: [1, 0] }]);
    expect(parseAnswers({ a: 1, b: "2", c: -1, d: 1.5 })).toEqual({ a: 1 });
    expect(parseAnswers([1, 2])).toEqual({});
  });
});

describe("timed quiz: score, pass mark and XP", () => {
  it.each([
    [30, true, 300, 100],
    [27, true, 270, 90],
    [21, true, 210, 70],
    [20, false, 0, 67],
    [0, false, 0, 0],
  ])("%i of 30 correct → passed %s, %i XP, %i%%", (n, passed, xp, percent) => {
    const g = gradeAttempt(questions, answersWithCorrect(n), rules);
    expect(g).toMatchObject({ total: 30, correct: n, answered: 30, passed, xp, percent });
  });

  it("counts unanswered questions as not correct", () => {
    const g = gradeAttempt(questions, { q1: questions[0]!.correctIndex }, rules);
    expect(g).toMatchObject({ correct: 1, answered: 1, passed: false, xp: 0 });
  });

  it("grades only from the server's correct answers (an answer for an unknown question changes nothing)", () => {
    const g = gradeAttempt(questions, { ...answersWithCorrect(21), fake: 0 }, rules);
    expect(g.correct).toBe(21);
  });
});

describe("timed quiz: server clock", () => {
  it("counts down and allows a short grace period for requests sent in time", () => {
    const now = new Date("2026-11-29T10:00:00Z");
    const expires = new Date(now.getTime() + 20 * 60_000);
    expect(secondsLeft(expires, now)).toBe(1200);
    expect(secondsLeft(new Date(now.getTime() - 5000), now)).toBe(0);
    expect(isExpired(expires, new Date(expires.getTime() + GRACE_SECONDS * 1000))).toBe(false);
    expect(isExpired(expires, new Date(expires.getTime() + GRACE_SECONDS * 1000 + 1))).toBe(true);
    expect(formatDuration(725)).toBe("12:05");
  });
});
