import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, handleRouteError, jsonError } from "@/lib/api";
import { assertUser } from "@/lib/auth/session";
import { AttemptError, saveAnswer } from "@/lib/challenges/attempts";
import { rateLimit } from "@/lib/rate-limit";

const bodySchema = z.object({
  questionId: z.string().min(1).max(40),
  /** Position of the option as shown to the participant; null clears the answer. */
  option: z.number().int().min(0).max(20).nullable(),
});

/** Autosave of one answer. The server maps the shown option to the original one and keeps the clock. */
export async function PUT(request: Request, ctx: RouteContext<"/api/challenges/attempts/[attemptId]/answers">) {
  try {
    assertSameOrigin(request);
    const viewer = await assertUser();
    rateLimit(`attempt-answer:${viewer.id}`, 240, 60_000);
    const { attemptId } = await ctx.params;
    const body = bodySchema.parse(await request.json().catch(() => ({})));
    const res = await saveAnswer(attemptId.slice(0, 40), viewer, body.questionId, body.option);
    return NextResponse.json({ ok: true, ...res }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof AttemptError) return jsonError(err.status, err.message);
    return handleRouteError(err);
  }
}
