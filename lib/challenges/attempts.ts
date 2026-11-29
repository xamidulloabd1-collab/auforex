import "server-only";
import { awardAchievement } from "@/lib/achievements";
import { AuthorizationError, type Viewer } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/db";
import { challengePhase } from "@/lib/data/challenges";
import { publicMediaUrl } from "@/lib/storage/keys";
import {
  buildLayout,
  cryptoRandom,
  gradeAttempt,
  isExpired,
  originalOption,
  parseAnswers,
  parseLayout,
  secondsLeft,
  shownOption,
  GRACE_SECONDS,
  type Answers,
} from "./quiz-engine";

const isUniqueViolation = (err: unknown) => !!err && typeof err === "object" && (err as { code?: string }).code === "P2002";

/** A request the participant can fix (shown as is). */
export class AttemptError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const challengeRules = {
  id: true,
  slug: true,
  title: true,
  type: true,
  status: true,
  startsAt: true,
  endsAt: true,
  isFree: true,
  timeLimitMinutes: true,
  xpPerCorrect: true,
  maxScore: true,
  passingScore: true,
} as const;

type RulesRow = Prisma.ChallengeGetPayload<{ select: typeof challengeRules }>;

export function isTimedQuiz(c: { type: string; timeLimitMinutes: number | null }) {
  return c.type === "QUIZ" && c.timeLimitMinutes != null && c.timeLimitMinutes > 0;
}

/** Who may take part: free challenges — every signed-in user; the others — PRO and admins. */
export function canTakeChallenge(c: { isFree: boolean }, viewer: Pick<Viewer, "hasPremium" | "isAdmin"> | null) {
  if (!viewer) return false;
  return c.isFree || viewer.hasPremium || viewer.isAdmin;
}

async function loadQuestions(challengeId: string) {
  return prisma.challengeQuestion.findMany({
    where: { challengeId },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    select: { id: true, prompt: true, options: true, correctIndex: true, explanation: true, points: true, lesson: { select: { slug: true, title: true, order: true, isPublished: true } } },
  });
}

/**
 * Closes the attempt once (the first caller wins), grades it from the saved answers, pays XP through the
 * unique ledger row and keeps the participant's best score as the challenge submission.
 */
export async function finishAttempt(attemptId: string, reason: "SUBMITTED" | "TIMEOUT") {
  // Atomic close: answers saved before this statement are graded; later saves are refused.
  const closed = await prisma.$queryRaw<{ id: string; challengeId: string; userId: string; answers: unknown; finishedAt: Date }[]>`
    UPDATE "ChallengeAttempt"
       SET "finishedAt" = LEAST(now(), "expiresAt" + make_interval(secs => ${GRACE_SECONDS})),
           "finishReason" = ${reason}::"AttemptFinish",
           "updatedAt" = now()
     WHERE "id" = ${attemptId} AND "finishedAt" IS NULL
 RETURNING "id", "challengeId", "userId", "answers", "finishedAt"`;
  const row = closed[0];
  if (!row) return; // already finished by another request

  const challenge = await prisma.challenge.findUniqueOrThrow({ where: { id: row.challengeId }, select: challengeRules });
  const questions = await loadQuestions(row.challengeId);
  const answers = parseAnswers(row.answers);
  const grade = gradeAttempt(questions, answers, { maxScore: challenge.maxScore, passingScore: challenge.passingScore, xpPerCorrect: challenge.xpPerCorrect });

  await prisma.challengeAttempt.update({
    where: { id: row.id },
    data: { correctCount: grade.correct, totalCount: grade.total, score: grade.score, passed: grade.passed },
  });

  if (grade.passed && grade.xp > 0) {
    try {
      // The unique (userId, challengeId) key makes a second award impossible, even under concurrency.
      await prisma.$transaction([
        prisma.xpAward.create({ data: { userId: row.userId, challengeId: row.challengeId, attemptId: row.id, amount: grade.xp } }),
        prisma.challengeAttempt.update({ where: { id: row.id }, data: { xpAwarded: grade.xp } }),
      ]);
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }

  // The best attempt is the participant's submission (participants count, dashboard, admin list).
  const existing = await prisma.challengeSubmission.findUnique({
    where: { challengeId_userId: { challengeId: row.challengeId, userId: row.userId } },
    select: { score: true },
  });
  if (!existing || (existing.score ?? -1) < grade.score) {
    const data = { answers, autoScore: grade.score, score: grade.score, status: "REVIEWED" as const, reviewedAt: row.finishedAt, submittedAt: row.finishedAt };
    await prisma.challengeSubmission.upsert({
      where: { challengeId_userId: { challengeId: row.challengeId, userId: row.userId } },
      update: data,
      create: { challengeId: row.challengeId, userId: row.userId, ...data },
    });
  }

  await awardAchievement(row.userId, "FIRST_CHALLENGE", row.challengeId);
  if (grade.passed) await awardAchievement(row.userId, "CHALLENGE_PASSED", row.challengeId);
  if (grade.total > 0 && grade.correct === grade.total) await awardAchievement(row.userId, "PERFECT_QUIZ", row.challengeId);
}

/** Finishes this user's attempts whose time is up (they are graded with the answers saved in time). */
export async function closeExpiredAttempts(challengeId: string, userId: string) {
  const stale = await prisma.challengeAttempt.findMany({
    where: { challengeId, userId, finishedAt: null, expiresAt: { lt: new Date(Date.now() - GRACE_SECONDS * 1000) } },
    select: { id: true },
  });
  for (const a of stale) await finishAttempt(a.id, "TIMEOUT");
}

async function rulesForViewer(challengeId: string, viewer: Viewer) {
  const challenge = await prisma.challenge.findUnique({ where: { id: challengeId }, select: challengeRules });
  if (!challenge || (challenge.status === "DRAFT" && !viewer.isAdmin)) throw new AttemptError(404, "Challenge topilmadi");
  if (!isTimedQuiz(challenge)) throw new AttemptError(409, "Bu challenge vaqtli test emas");
  if (!canTakeChallenge(challenge, viewer)) throw new AuthorizationError(403, "Bu challenge’da qatnashish uchun PRO obuna kerak");
  return challenge;
}

function assertOpen(challenge: RulesRow) {
  const phase = challengePhase(challenge);
  if (challenge.status !== "PUBLISHED" || phase !== "OPEN") {
    throw new AttemptError(409, phase === "UPCOMING" ? "Challenge hali boshlanmagan" : "Challenge hozir faol emas");
  }
}

/** Starts a new attempt, or returns the one still running (a reload continues the same test). */
export async function startOrResumeAttempt(challengeId: string, viewer: Viewer) {
  const challenge = await rulesForViewer(challengeId, viewer);
  await closeExpiredAttempts(challenge.id, viewer.id);
  const running = await prisma.challengeAttempt.findFirst({
    where: { challengeId: challenge.id, userId: viewer.id, finishedAt: null },
    select: { id: true },
  });
  if (running) return { attemptId: running.id, slug: challenge.slug, resumed: true };
  assertOpen(challenge);

  const questions = await prisma.challengeQuestion.findMany({ where: { challengeId: challenge.id }, select: { id: true, options: true } });
  if (questions.length === 0) throw new AttemptError(409, "Bu testda hali savollar yo‘q");
  const last = await prisma.challengeAttempt.findFirst({
    where: { challengeId: challenge.id, userId: viewer.id },
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const now = new Date();
  try {
    const created = await prisma.challengeAttempt.create({
      data: {
        challengeId: challenge.id,
        userId: viewer.id,
        number: (last?.number ?? 0) + 1,
        layout: buildLayout(questions, cryptoRandom),
        startedAt: now,
        expiresAt: new Date(now.getTime() + challenge.timeLimitMinutes! * 60_000),
      },
      select: { id: true },
    });
    return { attemptId: created.id, slug: challenge.slug, resumed: false };
  } catch (err) {
    // Two "start" clicks at once: the second one continues the attempt the first one created.
    if (isUniqueViolation(err)) {
      const again = await prisma.challengeAttempt.findFirst({ where: { challengeId: challenge.id, userId: viewer.id, finishedAt: null }, select: { id: true } });
      if (again) return { attemptId: again.id, slug: challenge.slug, resumed: true };
    }
    throw err;
  }
}

async function ownAttempt(attemptId: string, viewer: Viewer) {
  const attempt = await prisma.challengeAttempt.findUnique({
    where: { id: attemptId },
    select: { id: true, userId: true, challengeId: true, layout: true, expiresAt: true, finishedAt: true },
  });
  if (!attempt || attempt.userId !== viewer.id) throw new AttemptError(404, "Urinish topilmadi");
  return attempt;
}

/**
 * Saves one answer atomically (jsonb merge, so quick clicks on different questions never overwrite
 * each other). `shownIndex` is the position the participant saw; null clears the answer.
 */
export async function saveAnswer(attemptId: string, viewer: Viewer, questionId: string, shownIndex: number | null) {
  const attempt = await ownAttempt(attemptId, viewer);
  if (attempt.finishedAt) throw new AttemptError(409, "Test yakunlangan — javoblarni o‘zgartirib bo‘lmaydi");
  if (isExpired(attempt.expiresAt)) {
    await finishAttempt(attempt.id, "TIMEOUT");
    throw new AttemptError(409, "Vaqt tugadi — test yakunlandi");
  }
  const layout = parseLayout(attempt.layout);
  let changed: number;
  if (shownIndex === null) {
    if (!layout.some((it) => it.q === questionId)) throw new AttemptError(400, "Savol bu testga tegishli emas");
    changed = await prisma.$executeRaw`
      UPDATE "ChallengeAttempt" SET "answers" = "answers" - ${questionId}, "updatedAt" = now()
       WHERE "id" = ${attempt.id} AND "finishedAt" IS NULL AND now() <= "expiresAt" + make_interval(secs => ${GRACE_SECONDS})`;
  } else {
    const original = originalOption(layout, questionId, shownIndex);
    if (original === null) throw new AttemptError(400, "Javob varianti noto‘g‘ri");
    changed = await prisma.$executeRaw`
      UPDATE "ChallengeAttempt" SET "answers" = "answers" || jsonb_build_object(${questionId}::text, ${original}::int), "updatedAt" = now()
       WHERE "id" = ${attempt.id} AND "finishedAt" IS NULL AND now() <= "expiresAt" + make_interval(secs => ${GRACE_SECONDS})`;
  }
  if (changed === 0) throw new AttemptError(409, "Test yakunlangan — javob saqlanmadi");
  return { savedAt: new Date().toISOString() };
}

/** Participant ends the test (or the browser's timer does). */
export async function submitAttempt(attemptId: string, viewer: Viewer) {
  const attempt = await ownAttempt(attemptId, viewer);
  // The deadline itself (not deadline + grace) decides the label: the browser finishes at 0:00, inside the grace window.
  if (!attempt.finishedAt) await finishAttempt(attempt.id, Date.now() >= attempt.expiresAt.getTime() ? "TIMEOUT" : "SUBMITTED");
  const slug = await prisma.challenge.findUniqueOrThrow({ where: { id: attempt.challengeId }, select: { slug: true } });
  return { resultUrl: `/challenge/${slug.slug}/result/${attempt.id}` };
}

/** What the test page needs: prompts and shuffled options only — no correct answers. */
export async function getRunnerState(slug: string, viewer: Viewer) {
  const challenge = await prisma.challenge.findUnique({ where: { slug }, select: challengeRules });
  if (!challenge || !isTimedQuiz(challenge) || (challenge.status === "DRAFT" && !viewer.isAdmin)) return null;
  await closeExpiredAttempts(challenge.id, viewer.id);
  const attempt = await prisma.challengeAttempt.findFirst({
    where: { challengeId: challenge.id, userId: viewer.id, finishedAt: null },
    select: { id: true, number: true, layout: true, answers: true, startedAt: true, expiresAt: true },
  });
  if (!attempt) return { challenge, attempt: null };
  const layout = parseLayout(attempt.layout);
  const answers = parseAnswers(attempt.answers);
  const byId = new Map((await prisma.challengeQuestion.findMany({ where: { challengeId: challenge.id }, select: { id: true, prompt: true, options: true } })).map((q) => [q.id, q]));
  const questions = layout
    .filter((it) => byId.has(it.q))
    .map((it) => {
      const q = byId.get(it.q)!;
      return { id: q.id, prompt: q.prompt, options: it.o.filter((i) => i < q.options.length).map((i) => q.options[i]!), selected: shownOption(layout, q.id, answers[q.id]) };
    });
  return {
    challenge,
    attempt: {
      id: attempt.id,
      number: attempt.number,
      expiresAt: attempt.expiresAt.toISOString(),
      serverNow: new Date().toISOString(),
      secondsLeft: secondsLeft(attempt.expiresAt),
      questions,
    },
  };
}

/** Results of a finished attempt: own attempts only (admins may open any). */
export async function getAttemptResult(slug: string, attemptId: string, viewer: Viewer) {
  const attempt = await prisma.challengeAttempt.findUnique({
    where: { id: attemptId },
    select: {
      id: true,
      userId: true,
      number: true,
      layout: true,
      answers: true,
      startedAt: true,
      expiresAt: true,
      finishedAt: true,
      finishReason: true,
      correctCount: true,
      totalCount: true,
      score: true,
      passed: true,
      xpAwarded: true,
      challenge: { select: { ...challengeRules, coverKey: true } },
    },
  });
  if (!attempt || attempt.challenge.slug !== slug || (attempt.userId !== viewer.id && !viewer.isAdmin)) return null;
  if (!attempt.finishedAt) {
    if (!isExpired(attempt.expiresAt)) return { running: true as const };
    await finishAttempt(attempt.id, "TIMEOUT");
    return getAttemptResult(slug, attemptId, viewer);
  }
  const questions = await loadQuestions(attempt.challenge.id);
  const byId = new Map(questions.map((q) => [q.id, q]));
  const layout = parseLayout(attempt.layout);
  const answers: Answers = parseAnswers(attempt.answers);
  const items = layout
    .filter((it) => byId.has(it.q))
    .map((it, i) => {
      const q = byId.get(it.q)!;
      const picked = answers[q.id];
      return {
        n: i + 1,
        prompt: q.prompt,
        // Options in the order the participant saw them.
        options: it.o.filter((o) => o < q.options.length).map((o) => ({ text: q.options[o]!, correct: o === q.correctIndex, picked: o === picked })),
        status: picked === undefined ? ("unanswered" as const) : picked === q.correctIndex ? ("correct" as const) : ("wrong" as const),
        explanation: q.explanation,
        lesson: q.lesson?.isPublished ? { slug: q.lesson.slug, title: q.lesson.title, number: q.lesson.order } : null,
      };
    });
  const xpTotal = await prisma.xpAward.aggregate({ where: { userId: attempt.userId }, _sum: { amount: true } });
  const awardedEarlier = attempt.xpAwarded === 0 ? await prisma.xpAward.findUnique({ where: { userId_challengeId: { userId: attempt.userId, challengeId: attempt.challenge.id } }, select: { amount: true, attemptId: true } }) : null;
  const review = new Map<string, { slug: string; title: string; number: number; wrong: number }>();
  for (const it of items) {
    if (it.status === "correct" || !it.lesson) continue;
    const r = review.get(it.lesson.slug) ?? { ...it.lesson, wrong: 0 };
    r.wrong++;
    review.set(it.lesson.slug, r);
  }
  const spentSeconds = Math.max(0, Math.min((attempt.finishedAt.getTime() - attempt.startedAt.getTime()) / 1000, attempt.challenge.timeLimitMinutes! * 60 + GRACE_SECONDS));
  return {
    running: false as const,
    challenge: { ...attempt.challenge, coverUrl: publicMediaUrl(attempt.challenge.coverKey) },
    attempt: {
      id: attempt.id,
      number: attempt.number,
      finishReason: attempt.finishReason,
      correct: attempt.correctCount ?? 0,
      total: attempt.totalCount ?? items.length,
      wrong: items.filter((i) => i.status === "wrong").length,
      unanswered: items.filter((i) => i.status === "unanswered").length,
      percent: attempt.totalCount ? Math.round(((attempt.correctCount ?? 0) * 100) / attempt.totalCount) : 0,
      passed: Boolean(attempt.passed),
      xpAwarded: attempt.xpAwarded,
      xpEarlier: awardedEarlier && awardedEarlier.attemptId !== attempt.id ? awardedEarlier.amount : 0,
      spentSeconds,
    },
    items,
    reviewLessons: [...review.values()].sort((a, b) => a.number - b.number),
    xpTotal: xpTotal._sum.amount ?? 0,
  };
}

/** Challenge page summary for one participant: running attempt, history, XP from this challenge. */
export async function getParticipantSummary(challengeId: string, userId: string) {
  await closeExpiredAttempts(challengeId, userId);
  const [attempts, award] = await Promise.all([
    prisma.challengeAttempt.findMany({
      where: { challengeId, userId },
      orderBy: { number: "desc" },
      take: 10,
      select: { id: true, number: true, startedAt: true, expiresAt: true, finishedAt: true, correctCount: true, totalCount: true, score: true, passed: true, xpAwarded: true },
    }),
    prisma.xpAward.findUnique({ where: { userId_challengeId: { userId, challengeId } }, select: { amount: true } }),
  ]);
  return { running: attempts.find((a) => !a.finishedAt) ?? null, finished: attempts.filter((a) => a.finishedAt), xpEarned: award?.amount ?? 0 };
}

/** Total XP of a user (sum of the ledger). */
export async function totalXp(userId: string) {
  const r = await prisma.xpAward.aggregate({ where: { userId }, _sum: { amount: true } });
  return r._sum.amount ?? 0;
}
