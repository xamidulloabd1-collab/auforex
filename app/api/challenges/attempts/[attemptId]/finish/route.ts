import { NextResponse } from "next/server";
import { assertSameOrigin, handleRouteError, jsonError } from "@/lib/api";
import { assertUser } from "@/lib/auth/session";
import { AttemptError, submitAttempt } from "@/lib/challenges/attempts";
import { rateLimit } from "@/lib/rate-limit";

/** Ends the attempt. The score is computed on the server from the saved answers only. */
export async function POST(request: Request, ctx: RouteContext<"/api/challenges/attempts/[attemptId]/finish">) {
  try {
    assertSameOrigin(request);
    const viewer = await assertUser();
    rateLimit(`attempt-finish:${viewer.id}`, 20, 60_000);
    const { attemptId } = await ctx.params;
    const res = await submitAttempt(attemptId.slice(0, 40), viewer);
    return NextResponse.json({ ok: true, ...res }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof AttemptError) return jsonError(err.status, err.message);
    return handleRouteError(err);
  }
}
