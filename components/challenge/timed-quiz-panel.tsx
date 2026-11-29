import Link from "next/link";
import { CheckIcon, ClockIcon, HistoryIcon, LogInIcon, SparklesIcon } from "lucide-react";
import { getParticipantSummary } from "@/lib/challenges/attempts";
import { secondsLeft } from "@/lib/challenges/quiz-engine";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StartAttemptButton } from "./quiz-runner";

type Props = {
  challenge: { id: string; slug: string; timeLimitMinutes: number; questionCount: number; xpPerCorrect: number; maxXp: number; passingScore: number | null; maxScore: number };
  viewerId: string | null;
  isOpen: boolean;
};

const RULES = (c: Props["challenge"], passMark: number | null) => [
  `${c.questionCount} ta savol, har birida 4 ta javob varianti — faqat bittasi to‘g‘ri.`,
  `Vaqt: ${c.timeLimitMinutes} daqiqa. Taymer serverda ishlaydi; vaqt tugaganda test avtomatik yakunlanadi.`,
  "Savollar va javob variantlari har bir urinishda tasodifiy tartibda chiqadi.",
  "Javoblar avtomatik saqlanadi — sahifa yangilansa, test shu joydan davom etadi.",
  passMark != null ? `O‘tish chegarasi: ${passMark}% (kamida ${Math.ceil((passMark * c.questionCount) / 100)} ta to‘g‘ri javob).` : "O‘tish chegarasi belgilanmagan.",
  c.xpPerCorrect > 0
    ? `Har bir to‘g‘ri javob — ${c.xpPerCorrect} XP (maksimal ${c.maxXp} XP). XP faqat birinchi muvaffaqiyatli natija uchun bir marta beriladi.`
    : "Bu testda XP berilmaydi.",
  "To‘g‘ri javoblar va tushuntirishlar test yakunlangandan keyin ko‘rsatiladi.",
];

/** Rules, start/continue button, attempt history and XP status for a timed quiz. */
export async function TimedQuizPanel({ challenge, viewerId, isOpen }: Props) {
  const passMark = challenge.passingScore != null ? Math.round((challenge.passingScore * 100) / challenge.maxScore) : null;
  const summary = viewerId ? await getParticipantSummary(challenge.id, viewerId) : null;
  const best = summary?.finished.reduce<number | null>((m, a) => (a.score != null && (m == null || a.score > m) ? a.score : m), null) ?? null;

  return (
    <div className="grid gap-5" data-testid="timed-quiz-panel">
      <section className="card-surface p-6" aria-labelledby="rules-title">
        <h3 id="rules-title" className="font-display text-lg font-bold">
          Test qoidalari
        </h3>
        <ul className="mt-4 grid gap-2.5 text-sm text-muted-foreground">
          {RULES(challenge, passMark).map((r) => (
            <li key={r} className="flex gap-2">
              <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" /> {r}
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {!viewerId ? (
            <>
              <Button asChild size="lg">
                <Link href={`/login?next=${encodeURIComponent(`/challenge/${challenge.slug}`)}`}>
                  <LogInIcon /> Kirish va testni boshlash
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href={`/register?next=${encodeURIComponent(`/challenge/${challenge.slug}`)}`}>Ro‘yxatdan o‘tish (bepul)</Link>
              </Button>
            </>
          ) : summary?.running ? (
            <>
              <Button asChild size="lg" data-testid="continue-attempt">
                <Link href={`/challenge/${challenge.slug}/test`}>
                  <ClockIcon /> Testni davom ettirish
                </Link>
              </Button>
              <span className="text-sm text-muted-foreground">
                {summary.running.number}-urinish davom etmoqda · {Math.ceil(secondsLeft(summary.running.expiresAt) / 60)} daqiqa qoldi
              </span>
            </>
          ) : isOpen ? (
            <StartAttemptButton challengeId={challenge.id} label={summary && summary.finished.length > 0 ? (summary.xpEarned > 0 ? "Qayta ishlash (mashq)" : "Qayta urinish") : "Testni boshlash"} />
          ) : (
            <p className="text-sm text-muted-foreground">Challenge hozir faol emas.</p>
          )}
        </div>
      </section>

      {summary && (summary.finished.length > 0 || summary.xpEarned > 0) && (
        <section className="card-surface p-6" aria-labelledby="history-title" data-testid="attempt-history">
          <div className="flex flex-wrap items-center gap-3">
            <h3 id="history-title" className="flex items-center gap-2 font-display text-lg font-bold">
              <HistoryIcon className="size-4 text-gold-soft" /> Natijalaringiz
            </h3>
            {best != null && <Badge variant="outline">Eng yaxshi natija: {best}%</Badge>}
            {summary.xpEarned > 0 && (
              <Badge>
                <SparklesIcon className="size-3" /> {summary.xpEarned} XP olingan
              </Badge>
            )}
          </div>
          <ul className="mt-4 grid gap-2">
            {summary.finished.map((a) => (
              <li key={a.id}>
                <Link href={`/challenge/${challenge.slug}/result/${a.id}`} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm transition hover:border-primary/40">
                  <span className="font-mono text-xs text-muted-foreground">{a.number}-urinish</span>
                  <span className="font-mono">
                    {a.correctCount}/{a.totalCount} · {a.score}%
                  </span>
                  <Badge variant={a.passed ? "success" : "secondary"}>{a.passed ? "O‘tdi" : "O‘tmadi"}</Badge>
                  {a.xpAwarded > 0 && <span className="text-xs text-gold-soft">+{a.xpAwarded} XP</span>}
                  <span className="ml-auto text-xs text-muted-foreground">{formatDateTime(a.finishedAt!)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
