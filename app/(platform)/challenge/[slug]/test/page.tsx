import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getRunnerState } from "@/lib/challenges/attempts";
import { QuizRunner } from "@/components/challenge/quiz-runner";

export const metadata: Metadata = { title: "Test", robots: { index: false } };

/** The running attempt of a timed quiz. A reload continues it with the saved answers and the server clock. */
export default async function ChallengeTestPage({ params }: PageProps<"/challenge/[slug]/test">) {
  const { slug } = await params;
  const viewer = await requireUser(`/challenge/${slug}/test`);
  const state = await getRunnerState(slug, viewer);
  if (!state) notFound();
  if (!state.attempt) redirect(`/challenge/${slug}`);
  const a = state.attempt;
  return (
    <QuizRunner
      key={a.id}
      attemptId={a.id}
      title={state.challenge.title}
      expiresAt={a.expiresAt}
      serverNow={a.serverNow}
      initialSecondsLeft={a.secondsLeft}
      questions={a.questions}
    />
  );
}
