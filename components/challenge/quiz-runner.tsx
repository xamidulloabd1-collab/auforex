"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, CloudIcon, FlagIcon, Loader2Icon, PlayIcon, TimerIcon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Question = { id: string; prompt: string; options: string[]; selected: number | null };
const LETTERS = ["A", "B", "C", "D", "E", "F"];

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const json = (await res.json().catch(() => ({}))) as { error?: string; resultUrl?: string; testUrl?: string };
  if (!res.ok) throw Object.assign(new Error(json.error ?? "Xatolik yuz berdi"), { status: res.status });
  return json;
}

/** "Testni boshlash" / "Davom ettirish": the server creates (or returns) the attempt and starts its clock. */
export function StartAttemptButton({ challengeId, label, variant = "default" }: { challengeId: string; label: string; variant?: "default" | "outline" }) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  return (
    <Button
      size="lg"
      variant={variant}
      disabled={pending}
      data-testid="start-attempt"
      onClick={async () => {
        setPending(true);
        try {
          const res = await call(`/api/challenges/${challengeId}/attempts`, "POST");
          router.push(res.testUrl!);
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Testni boshlab bo‘lmadi");
          setPending(false);
        }
      }}
    >
      {pending ? <Loader2Icon className="animate-spin" /> : <PlayIcon />} {label}
    </Button>
  );
}

function clock(seconds: number) {
  const s = Math.max(0, seconds);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function QuizRunner({
  attemptId,
  title,
  expiresAt,
  serverNow,
  initialSecondsLeft,
  questions,
}: {
  attemptId: string;
  title: string;
  expiresAt: string;
  serverNow: string;
  initialSecondsLeft: number;
  questions: Question[];
}) {
  const router = useRouter();
  const total = questions.length;
  const [answers, setAnswers] = React.useState<Record<string, number | null>>(() => Object.fromEntries(questions.map((q) => [q.id, q.selected])));
  const [current, setCurrent] = React.useState(() => Math.max(0, questions.findIndex((q) => q.selected === null)));
  const [saving, setSaving] = React.useState(0);
  const [finishing, setFinishing] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [left, setLeft] = React.useState(initialSecondsLeft);
  const finishedRef = React.useRef(false);
  const queue = React.useRef<Promise<unknown>>(Promise.resolve());
  const cardRef = React.useRef<HTMLElement>(null);
  const shownRef = React.useRef(current);

  // On a question change, bring the card's top back into view (on phones it can sit under the sticky bars).
  React.useEffect(() => {
    if (shownRef.current === current) return;
    shownRef.current = current;
    const card = cardRef.current;
    if (card && card.getBoundingClientRect().top < 160) card.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [current]);

  const answered = Object.values(answers).filter((v) => v !== null).length;
  const q = questions[current]!;

  const finish = React.useCallback(
    async (auto: boolean) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setFinishing(true);
      try {
        await queue.current.catch(() => undefined); // let the last answers reach the server first
        const res = await call(`/api/challenges/attempts/${attemptId}/finish`, "POST");
        if (auto) toast.message("Vaqt tugadi — test avtomatik yakunlandi");
        router.replace(res.resultUrl!);
      } catch (err) {
        finishedRef.current = false;
        setFinishing(false);
        toast.error(err instanceof Error ? err.message : "Testni yakunlab bo‘lmadi");
      }
    },
    [attemptId, router],
  );

  // The deadline is the server's: the device clock only measures the time passed since the page loaded,
  // corrected by the difference between the two clocks, so a wrong device time cannot add minutes.
  React.useEffect(() => {
    const offset = new Date(serverNow).getTime() - Date.now();
    const deadline = new Date(expiresAt).getTime();
    const tick = () => {
      const s = Math.max(0, Math.ceil((deadline - (Date.now() + offset)) / 1000));
      setLeft(s);
      if (s <= 0) {
        clearInterval(timer);
        void finish(true);
      }
    };
    const timer = setInterval(tick, 500);
    tick();
    return () => clearInterval(timer);
  }, [serverNow, expiresAt, finish]);

  function choose(questionId: string, option: number) {
    if (finishedRef.current || left <= 0) return;
    const previous = answers[questionId] ?? null;
    const next = previous === option ? null : option; // a second click on the same answer clears it
    setAnswers((a) => ({ ...a, [questionId]: next }));
    setSaving((n) => n + 1);
    // Saves run one after another, so the server always ends with the last choice.
    const job = queue.current
      .catch(() => undefined)
      .then(() => call(`/api/challenges/attempts/${attemptId}/answers`, "PUT", { questionId, option: next }))
      .catch((err: Error & { status?: number }) => {
        setAnswers((a) => ({ ...a, [questionId]: previous }));
        if (err.status === 409) void finish(true);
        else toast.error(`${err.message}. Javob saqlanmadi — qayta tanlang.`);
      })
      .finally(() => setSaving((n) => n - 1));
    queue.current = job;
  }

  const urgent = left <= 60;
  const warn = left <= 180;

  return (
    <div className="mx-auto max-w-5xl px-4 pb-44 sm:px-6 lg:px-8 lg:pb-28" data-testid="quiz-runner">
      {/* Sticky status bar: timer, progress, save state */}
      <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-20 -mx-4 border-b border-border bg-background/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:top-[72px]">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-sm font-semibold sm:text-base">{title}</p>
            <p className="text-xs text-muted-foreground" aria-live="polite">
              Javob berildi:{" "}
              <span className="font-mono text-foreground" data-testid="answered-count">
                {answered}
              </span>
              /{total}
              <span className="ml-3 inline-flex items-center gap-1">
                {saving > 0 ? <Loader2Icon className="size-3 animate-spin" /> : <CloudIcon className="size-3" />}
                <span data-testid="save-state">{saving > 0 ? "Saqlanmoqda…" : "Saqlandi"}</span>
              </span>
            </p>
          </div>
          <div
            className={cn(
              "tabular flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-lg font-semibold sm:text-xl",
              urgent ? "border-destructive/50 bg-destructive/15 text-red-300" : warn ? "border-warning/40 bg-warning/10 text-amber-300" : "border-primary/30 bg-primary/10 text-gold-soft",
            )}
            role="timer"
            aria-label={`Qolgan vaqt ${clock(left)}`}
            data-testid="timer"
          >
            <TimerIcon className="size-4 sm:size-5" />
            {clock(left)}
          </div>
        </div>
        <Progress value={(answered / Math.max(1, total)) * 100} className="mt-3 h-1.5" indicatorClassName="bg-primary" aria-label="Javoblar progressi" data-testid="quiz-progress" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_280px]">
        {/* Question */}
        <section ref={cardRef} className="card-surface scroll-mt-44 p-5 sm:p-7" aria-labelledby="q-title" data-testid="question">
          <p className="font-mono text-xs tracking-[0.14em] text-gold-soft uppercase">
            {current + 1}-savol · {total} tadan
          </p>
          <h2 id="q-title" className="mt-3 font-display text-lg leading-snug font-semibold whitespace-pre-line sm:text-xl" data-testid="question-prompt">
            {q.prompt}
          </h2>
          <div className="mt-6 grid gap-3" role="radiogroup" aria-labelledby="q-title">
            {q.options.map((opt, oi) => {
              const checked = answers[q.id] === oi;
              return (
                <button
                  key={oi}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  disabled={finishing}
                  onClick={() => choose(q.id, oi)}
                  data-testid="option"
                  className={cn(
                    "flex w-full items-start gap-3 rounded-xl border px-4 py-3.5 text-left text-[15px] leading-relaxed transition-colors",
                    checked ? "border-primary/70 bg-primary/12 text-foreground" : "border-border bg-surface hover:border-border-strong",
                  )}
                >
                  <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg border font-mono text-sm font-semibold", checked ? "border-primary bg-primary text-background" : "border-border-strong text-muted-foreground")}>
                    {checked ? <CheckIcon className="size-4" /> : LETTERS[oi]}
                  </span>
                  <span className="pt-0.5">{opt}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">Javob tanlanganda avtomatik saqlanadi. Tanlangan javobni bekor qilish uchun uni yana bosing.</p>
        </section>

        {/* Question map */}
        <aside className="card-surface h-fit p-5 lg:sticky lg:top-48" aria-label="Savollar xaritasi">
          <p className="font-display text-sm font-semibold">Savollar</p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-primary" /> javob berilgan
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm border border-border-strong" /> javobsiz
            </span>
          </div>
          <ol className="mt-4 grid grid-cols-6 gap-2 sm:grid-cols-10 lg:grid-cols-5" data-testid="question-map">
            {questions.map((item, i) => {
              const done = answers[item.id] !== null && answers[item.id] !== undefined;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setCurrent(i)}
                    aria-label={`${i + 1}-savol${done ? ", javob berilgan" : ", javobsiz"}`}
                    aria-current={i === current ? "step" : undefined}
                    data-answered={done ? "true" : "false"}
                    className={cn(
                      "grid h-9 w-full place-items-center rounded-lg border font-mono text-xs font-semibold transition-colors",
                      done ? "border-primary/60 bg-primary/90 text-background" : "border-border-strong text-muted-foreground hover:border-primary/40",
                      i === current && "ring-2 ring-gold-soft ring-offset-2 ring-offset-background",
                    )}
                  >
                    {i + 1}
                  </button>
                </li>
              );
            })}
          </ol>
          <Button className="mt-5 hidden w-full lg:inline-flex" variant="outline" onClick={() => setConfirmOpen(true)} disabled={finishing}>
            <FlagIcon /> Testni yakunlash
          </Button>
        </aside>
      </div>

      {/* Bottom navigation: above the phone tab bar, at the bottom of the screen on desktop */}
      <nav className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-background/95 px-4 py-3 backdrop-blur lg:bottom-0" aria-label="Savollar bo‘yicha harakat">
        <div className="mx-auto flex max-w-5xl items-center gap-2 sm:px-2">
          <Button variant="outline" onClick={() => setCurrent((c) => Math.max(0, c - 1))} disabled={current === 0} data-testid="prev-question">
            <ChevronLeftIcon /> <span className="hidden sm:inline">Oldingi</span>
          </Button>
          <Button variant="outline" onClick={() => setCurrent((c) => Math.min(total - 1, c + 1))} disabled={current === total - 1} data-testid="next-question">
            <span className="hidden sm:inline">Keyingi</span> <ChevronRightIcon />
          </Button>
          <div className="flex-1" />
          <Button onClick={() => setConfirmOpen(true)} disabled={finishing} data-testid="finish-attempt">
            {finishing ? <Loader2Icon className="animate-spin" /> : <FlagIcon />} Yakunlash
          </Button>
        </div>
      </nav>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Test yakunlansinmi?</AlertDialogTitle>
            <AlertDialogDescription>
              {total - answered > 0
                ? `${total - answered} ta savol javobsiz qoldi. Yakunlangandan keyin javoblarni o‘zgartirib bo‘lmaydi.`
                : "Barcha savollarga javob berdingiz. Yakunlangandan keyin javoblarni o‘zgartirib bo‘lmaydi."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Davom etish</AlertDialogCancel>
            <AlertDialogAction onClick={() => void finish(false)} data-testid="finish-confirm">
              Yakunlash
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
