import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeftIcon, AwardIcon, BookOpenIcon, CheckCircle2Icon, CircleDashedIcon, ClockIcon, LayoutDashboardIcon, SparklesIcon, TargetIcon, XCircleIcon } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getAttemptResult, isTimedQuiz } from "@/lib/challenges/attempts";
import { formatDuration } from "@/lib/challenges/quiz-engine";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RiskDisclaimer } from "@/components/shared/risk-disclaimer";
import { StartAttemptButton } from "@/components/challenge/quiz-runner";
import { challengePhase } from "@/lib/data/challenges";

export const metadata: Metadata = { title: "Test natijasi", robots: { index: false } };

const LETTERS = ["A", "B", "C", "D", "E", "F"];

export default async function AttemptResultPage({ params }: PageProps<"/challenge/[slug]/result/[attemptId]">) {
  const { slug, attemptId } = await params;
  const viewer = await requireUser(`/challenge/${slug}/result/${attemptId}`);
  const data = await getAttemptResult(slug, attemptId, viewer);
  if (!data) notFound();
  if (data.running) redirect(`/challenge/${slug}/test`);
  const { challenge, attempt, items, reviewLessons, xpTotal } = data;
  const passMark = challenge.passingScore != null ? Math.round((challenge.passingScore * 100) / challenge.maxScore) : null;
  const canRetake = isTimedQuiz(challenge) && challenge.status === "PUBLISHED" && challengePhase(challenge) === "OPEN";

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12" data-testid="attempt-result">
      <Link href={`/challenge/${challenge.slug}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> {challenge.title}
      </Link>

      {/* Summary */}
      <section className="card-surface relative mt-6 overflow-hidden p-6 sm:p-8" aria-labelledby="result-title">
        <div aria-hidden className="hairline-top absolute inset-x-0 top-0 h-px" />
        <div aria-hidden className={cn("pointer-events-none absolute -top-24 -right-16 size-72 rounded-full blur-3xl", attempt.passed ? "bg-primary/15" : "bg-destructive/10")} />
        <div className="relative flex flex-col gap-8 md:flex-row md:items-center">
          <div className="flex-1">
            <p className="font-mono text-xs tracking-[0.16em] text-muted-foreground uppercase">
              {attempt.number}-urinish · {attempt.finishReason === "TIMEOUT" ? "vaqt tugashi bilan yakunlandi" : "yakunlandi"}
            </p>
            <h1 id="result-title" className="mt-2 font-display text-3xl font-extrabold sm:text-4xl" data-testid="result-outcome">
              {attempt.passed ? "Challenge muvaffaqiyatli yakunlandi" : "Challenge o‘tilmadi"}
            </h1>
            <p className="mt-2 max-w-xl text-muted-foreground">
              {attempt.passed
                ? "Tabriklaymiz! Bilimlaringiz o‘tish chegarasidan yuqori."
                : `O‘tish uchun kamida ${passMark ?? 0}% to‘g‘ri javob kerak. Quyidagi tushuntirishlar va tavsiya etilgan darslarni ko‘rib chiqing.`}
            </p>
          </div>
          <div className="flex items-center gap-6">
            <div className="text-center">
              <p className={cn("font-display text-6xl font-extrabold tabular", attempt.passed ? "gold-text" : "text-foreground")} data-testid="result-percent">
                {attempt.percent}%
              </p>
              <p className="mt-1 font-mono text-sm text-muted-foreground" data-testid="result-correct">
                {attempt.correct}/{attempt.total} to‘g‘ri
              </p>
            </div>
            {attempt.passed && (
              <div className="grid justify-items-center gap-2 text-center" data-testid="result-badge">
                <span className="grid size-20 place-items-center rounded-full border-2 border-primary/70 bg-[radial-gradient(circle_at_30%_25%,#f3dfa6,#c9a45c_45%,#7a5a22)] text-background shadow-[0_10px_40px_-10px_rgb(201_164_92/0.7)]">
                  <AwardIcon className="size-10" strokeWidth={1.75} />
                </span>
                <span className="max-w-32 text-xs font-semibold text-gold-soft">Forex bilimlari bo‘yicha muvaffaqiyat nishoni</span>
              </div>
            )}
          </div>
        </div>

        <dl className="relative mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "To‘g‘ri", value: attempt.correct, icon: CheckCircle2Icon, tone: "text-success", id: "correct" },
            { label: "Noto‘g‘ri", value: attempt.wrong, icon: XCircleIcon, tone: "text-red-300", id: "wrong" },
            { label: "Javobsiz", value: attempt.unanswered, icon: CircleDashedIcon, tone: "text-muted-foreground", id: "unanswered" },
            { label: "Foiz", value: `${attempt.percent}%`, icon: TargetIcon, tone: "text-gold-soft", id: "percent" },
            { label: "Sarflangan vaqt", value: formatDuration(attempt.spentSeconds), icon: ClockIcon, tone: "text-foreground", id: "time" },
            { label: "Olingan XP", value: `${attempt.xpAwarded} XP`, icon: SparklesIcon, tone: "text-gold-soft", id: "xp" },
          ].map((s) => (
            <div key={s.id} className="rounded-xl border border-border bg-surface px-4 py-3" data-testid={`stat-${s.id}`}>
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <s.icon className="size-3.5" /> {s.label}
              </dt>
              <dd className={cn("mt-1 font-mono text-xl font-semibold tabular", s.tone)}>{s.value}</dd>
            </div>
          ))}
        </dl>
        <p className="relative mt-4 text-sm text-muted-foreground" data-testid="xp-note">
          {attempt.xpAwarded > 0
            ? `Har bir to‘g‘ri javob uchun ${challenge.xpPerCorrect} XP. Jami XP’ingiz: ${xpTotal}.`
            : attempt.xpEarlier > 0
              ? `Bu challenge uchun XP avval berilgan (${attempt.xpEarlier} XP). Qayta ishlash mashq sifatida hisoblanadi. Jami XP’ingiz: ${xpTotal}.`
              : attempt.passed
                ? `Jami XP’ingiz: ${xpTotal}.`
                : "XP faqat challenge muvaffaqiyatli yakunlanganda beriladi."}
        </p>
        <div className="relative mt-6 flex flex-wrap gap-3">
          {canRetake && <StartAttemptButton challengeId={challenge.id} label={attempt.xpAwarded > 0 || attempt.xpEarlier > 0 ? "Qayta ishlash (mashq)" : "Qayta urinish"} variant="outline" />}
          <Button asChild variant="ghost" size="lg">
            <Link href="/dashboard/challenges">
              <LayoutDashboardIcon /> Mening challenge’larim
            </Link>
          </Button>
        </div>
      </section>

      {/* Lessons to review */}
      {reviewLessons.length > 0 && (
        <section className="mt-10" aria-labelledby="review-title">
          <h2 id="review-title" className="font-display text-2xl font-bold">
            Takrorlash tavsiya etiladigan darslar
          </h2>
          <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="review-lessons">
            {reviewLessons.map((l) => (
              <li key={l.slug}>
                <Link href={`/lessons/${l.slug}`} className="card-surface flex items-center gap-4 p-4 transition hover:border-primary/40">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/10 font-mono text-sm font-semibold text-gold-soft">{l.number}</span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 font-medium">{l.title}</span>
                    <span className="text-xs text-muted-foreground">{l.wrong} ta savolda xato yoki javobsiz</span>
                  </span>
                  <BookOpenIcon className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Every question with the explanation */}
      <section className="mt-10" aria-labelledby="explain-title">
        <h2 id="explain-title" className="font-display text-2xl font-bold">
          Savollar va tushuntirishlar
        </h2>
        <ol className="mt-5 grid gap-4" data-testid="result-items">
          {items.map((it) => (
            <li key={it.n} className="card-surface p-5 sm:p-6" data-testid="result-item" data-status={it.status}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-gold-soft">{it.n}-savol</span>
                <Badge variant={it.status === "correct" ? "success" : it.status === "wrong" ? "destructive" : "secondary"}>
                  {it.status === "correct" ? "To‘g‘ri" : it.status === "wrong" ? "Noto‘g‘ri" : "Javob berilmagan"}
                </Badge>
                {it.lesson && (
                  <Link href={`/lessons/${it.lesson.slug}`} className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-gold-soft">
                    <BookOpenIcon className="size-3.5" /> {it.lesson.number}-dars
                  </Link>
                )}
              </div>
              <p className="mt-3 font-display font-semibold whitespace-pre-line">{it.prompt}</p>
              <ul className="mt-4 grid gap-2">
                {it.options.map((o, oi) => (
                  <li
                    key={oi}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border px-4 py-2.5 text-sm",
                      o.correct ? "border-success/50 bg-success/10" : o.picked ? "border-destructive/50 bg-destructive/10" : "border-border bg-surface text-muted-foreground",
                    )}
                  >
                    <span className="font-mono text-xs font-semibold">{LETTERS[oi]}</span>
                    <span className="flex-1">{o.text}</span>
                    {o.correct && <span className="text-xs font-semibold text-success">to‘g‘ri javob</span>}
                    {o.picked && !o.correct && <span className="text-xs font-semibold text-red-300">sizning javobingiz</span>}
                    {o.picked && o.correct && <span className="sr-only">sizning javobingiz</span>}
                  </li>
                ))}
              </ul>
              {it.explanation && (
                <p className="mt-4 rounded-xl border border-border bg-surface/60 px-4 py-3 text-sm leading-relaxed text-muted-foreground" data-testid="explanation">
                  <span className="font-semibold text-foreground">Tushuntirish: </span>
                  {it.explanation}
                </p>
              )}
            </li>
          ))}
        </ol>
      </section>

      <RiskDisclaimer className="mt-10">Challenge ta’limiy faoliyat. Natijalar savdo tavsiyasi emas; real pul, depozit yoki real savdo talab qilinmaydi.</RiskDisclaimer>
    </div>
  );
}
