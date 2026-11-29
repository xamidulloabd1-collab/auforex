import { NextResponse } from "next/server";
import { assertSameOrigin, handleRouteError, jsonError } from "@/lib/api";
import { assertUser } from "@/lib/auth/session";
import { AttemptError, startOrResumeAttempt } from "@/lib/challenges/attempts";
import { rateLimit } from "@/lib/rate-limit";

/** Starts a timed quiz attempt, or returns the one still running (the clock keeps going on the server). */
export async function POST(request: Request, ctx: RouteContext<"/api/challenges/[id]/attempts">) {
  try {
    assertSameOrigin(request);
    const viewer = await assertUser();
    rateLimit(`attempt-start:${viewer.id}`, 10, 60_000);
    const { id } = await ctx.params;
    const res = await startOrResumeAttempt(id.slice(0, 40), viewer);
    return NextResponse.json({ ok: true, ...res, testUrl: `/challenge/${res.slug}/test` }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof AttemptError) return jsonError(err.status, err.message);
    return handleRouteError(err);
  }
}
