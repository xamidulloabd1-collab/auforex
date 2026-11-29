import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, ExternalLinkIcon, ImageIcon } from "lucide-react";
import { requireAdmin } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { SUBMISSION_STATUS_LABELS } from "@/lib/constants";
import { formatDateTime } from "@/lib/utils";
import { formatDuration } from "@/lib/challenges/quiz-engine";
import { Badge } from "@/components/ui/badge";
import { AdminTitle } from "@/components/admin/admin-title";
import { ReviewDialog } from "@/components/admin/review-dialog";

export default async function SubmissionsPage({ params }: PageProps<"/super-admin/challenges/[id]/submissions">) {
  await requireAdmin();
  const { id } = await params;
  const challenge = await prisma.challenge.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      type: true,
      status: true,
      maxScore: true,
      timeLimitMinutes: true,
      questions: { select: { id: true } },
      submissions: {
        orderBy: [{ status: "asc" }, { submittedAt: "asc" }],
        select: {
          id: true,
          content: true,
          linkUrl: true,
          attachmentKey: true,
          autoScore: true,
          status: true,
          score: true,
          feedback: true,
          submittedAt: true,
          reviewedAt: true,
          user: { select: { name: true, email: true } },
          result: { select: { rank: true } },
        },
      },
    },
  });
  if (!challenge) notFound();
  const locked = challenge.status === "RESULTS_PUBLISHED";

  if (challenge.timeLimitMinutes) {
    const attempts = await prisma.challengeAttempt.findMany({
      where: { challengeId: challenge.id },
      orderBy: [{ startedAt: "desc" }],
      take: 500,
      select: {
        id: true,
        number: true,
        startedAt: true,
        finishedAt: true,
        finishReason: true,
        correctCount: true,
        totalCount: true,
        score: true,
        passed: true,
        xpAwarded: true,
        user: { select: { name: true, email: true } },
      },
    });
    const finished = attempts.filter((a) => a.finishedAt);
    const people = new Set(attempts.map((a) => a.user.email)).size;
    const passedPeople = new Set(finished.filter((a) => a.passed).map((a) => a.user.email)).size;
    const avg = finished.length ? Math.round(finished.reduce((s, a) => s + (a.score ?? 0), 0) / finished.length) : 0;
    const xp = attempts.reduce((s, a) => s + a.xpAwarded, 0);
    return (
      <>
        <Link href={`/super-admin/challenges/${challenge.id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-4" /> {challenge.title}
        </Link>
        <AdminTitle title="Ishtirokchilar natijalari" description={`${people} ta ishtirokchi · ${attempts.length} ta urinish`} />
        <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Ishtirokchilar", people],
            ["Muvaffaqiyatli o‘tganlar", passedPeople],
            ["O‘rtacha natija", `${avg}%`],
            ["Berilgan XP", xp],
          ].map(([k, v]) => (
            <div key={String(k)} className="card-surface px-4 py-3">
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="mt-1 font-mono text-xl font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        {attempts.length === 0 ? (
          <p className="text-muted-foreground">Hali urinish yo‘q.</p>
        ) : (
          <div className="card-surface overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm" data-testid="attempts-table">
              <thead className="border-b border-border text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Ishtirokchi</th>
                  <th className="px-4 py-3 font-medium">Urinish</th>
                  <th className="px-4 py-3 font-medium">Boshlangan</th>
                  <th className="px-4 py-3 font-medium">Vaqt</th>
                  <th className="px-4 py-3 font-medium">Natija</th>
                  <th className="px-4 py-3 font-medium">Holat</th>
                  <th className="px-4 py-3 text-right font-medium">XP</th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((a) => (
                  <tr key={a.id} className="border-b border-border last:border-0" data-testid="attempt-row">
                    <td className="px-4 py-3">
                      <p className="font-medium">{a.user.name}</p>
                      <p className="text-xs text-muted-foreground">{a.user.email}</p>
                    </td>
                    <td className="px-4 py-3 font-mono">#{a.number}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{formatDateTime(a.startedAt)}</td>
                    <td className="px-4 py-3 font-mono text-xs">{a.finishedAt ? formatDuration((a.finishedAt.getTime() - a.startedAt.getTime()) / 1000) : "—"}</td>
                    <td className="px-4 py-3 font-mono">{a.finishedAt ? `${a.correctCount}/${a.totalCount} · ${a.score}%` : "—"}</td>
                    <td className="px-4 py-3">
                      {!a.finishedAt ? (
                        <Badge variant="warning">Davom etmoqda</Badge>
                      ) : (
                        <Badge variant={a.passed ? "success" : "secondary"}>
                          {a.passed ? "O‘tdi" : "O‘tmadi"}
                          {a.finishReason === "TIMEOUT" ? " · vaqt tugadi" : ""}
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-gold-soft">{a.xpAwarded || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <Link href={`/super-admin/challenges/${challenge.id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> {challenge.title}
      </Link>
      <AdminTitle title="Topshiriqlar" description={`${challenge.submissions.length} ta topshiriq${locked ? " · natijalar e’lon qilingan" : ""}`} />
      {challenge.submissions.length === 0 ? (
        <p className="text-muted-foreground">Hali topshiriq yo‘q.</p>
      ) : (
        <ul className="grid gap-4">
          {challenge.submissions.map((s) => (
            <li key={s.id} className="card-surface p-5" data-testid="submission-item">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{s.user.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {s.user.email} · {formatDateTime(s.submittedAt)}
                  </p>
                </div>
                <Badge variant={s.status === "PENDING" ? "warning" : s.status === "REVIEWED" ? "success" : "destructive"}>{SUBMISSION_STATUS_LABELS[s.status]}</Badge>
                {s.score != null && (
                  <span className="font-mono text-sm">
                    {s.score}/{challenge.maxScore}
                  </span>
                )}
                {s.result && <Badge>{s.result.rank}-o‘rin</Badge>}
                <ReviewDialog submissionId={s.id} maxScore={challenge.maxScore} initial={{ score: s.score, feedback: s.feedback }} disabled={locked} />
              </div>
              {challenge.type === "QUIZ" ? (
                <p className="mt-3 text-sm text-muted-foreground">Avtomatik baho: {s.autoScore ?? "—"} / {challenge.maxScore} ({challenge.questions.length} savol)</p>
              ) : (
                <div className="mt-4 grid gap-3">
                  {s.content && <p className="rounded-xl border border-border bg-surface p-4 text-sm leading-relaxed whitespace-pre-line">{s.content}</p>}
                  <div className="flex flex-wrap gap-4 text-sm">
                    {s.linkUrl && (
                      <a href={s.linkUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 text-gold-soft hover:underline">
                        Havola <ExternalLinkIcon className="size-3.5" />
                      </a>
                    )}
                    {s.attachmentKey && (
                      <a href={`/api/challenges/submissions/${s.id}/attachment`} target="_blank" className="inline-flex items-center gap-1.5 text-gold-soft hover:underline">
                        <ImageIcon className="size-4" /> Biriktirilgan rasm
                      </a>
                    )}
                  </div>
                </div>
              )}
              {s.feedback && <p className="mt-3 text-xs text-muted-foreground">Izoh: {s.feedback}</p>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
