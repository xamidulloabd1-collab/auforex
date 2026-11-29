import fs from "node:fs";
import path from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { registerUser, signIn, testAddress } from "./helpers";

/**
 * The first official challenge (created by a migration): a timed quiz with a server clock, autosaved answers,
 * shuffled order, server-side scoring and XP that is paid once. Runs serially: later steps reuse the user.
 */

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "admin@auforex.local";
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "ChangeMe-Admin-2026!";
const CHALLENGE_ID = "ch_forex_knowledge_challenge";
const RUN = Date.now().toString(36);
const PASSWORD = "Trader2026x";

type Question = { prompt: string; answer: string; wrong: string[]; explanation: string };
const content = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "content", "forex-knowledge-challenge.json"), "utf8")) as {
  challenge: { slug: string; title: string };
  questions: Question[];
};
const SLUG = content.challenge.slug;
const byPrompt = new Map(content.questions.map((q) => [q.prompt, q]));

let user: BrowserContext;

/** Picks the right (or a wrong) option of the question on screen and waits for the autosave. */
async function answerShown(page: Page, correct: boolean) {
  const q = byPrompt.get((await page.getByTestId("question-prompt").innerText()).trim());
  expect(q, "the question comes from content/forex-knowledge-challenge.json").toBeTruthy();
  const target = correct ? q!.answer : q!.wrong[0]!;
  const texts = await page.getByTestId("option").evaluateAll((els) => els.map((e) => e.lastElementChild?.textContent?.trim() ?? ""));
  expect(texts).toContain(target);
  const saved = page.waitForResponse((r) => r.url().endsWith("/answers") && r.request().method() === "PUT");
  await page.getByTestId("option").nth(texts.indexOf(target)).click();
  expect((await saved).status()).toBe(200);
}

async function answerAll(page: Page, correctCount: number, from = 0) {
  for (let i = from; i < 30; i++) {
    await page.getByTestId("question-map").getByRole("button").nth(i).click();
    await answerShown(page, i < correctCount);
  }
}

async function startTest(page: Page) {
  await page.goto(`/challenge/${SLUG}`);
  await page.getByTestId("start-attempt").click();
  await page.waitForURL(`**/challenge/${SLUG}/test`);
  await expect(page.getByTestId("quiz-runner")).toBeVisible();
}

async function finishTest(page: Page) {
  await page.getByTestId("finish-attempt").click();
  await page.getByTestId("finish-confirm").click();
  await page.waitForURL(`**/challenge/${SLUG}/result/**`);
  await expect(page.getByTestId("attempt-result")).toBeVisible();
}

test.describe.serial("Forex Knowledge Challenge — timed quiz", () => {
  test.afterAll(async () => {
    await user?.close();
  });

  test("guest sees the rules and a sign-in button; the test page needs an account", async ({ page }) => {
    await page.goto("/challenge");
    const card = page.getByTestId("challenge-card").filter({ hasText: content.challenge.title });
    await expect(card.getByTestId("challenge-meta")).toContainText("30 savol");
    await expect(card.getByTestId("challenge-meta")).toContainText("20 daqiqa");
    await expect(card.getByTestId("challenge-meta")).toContainText("300 XP");
    await page.goto(`/challenge/${SLUG}`);
    await expect(page.getByTestId("timed-quiz-panel")).toContainText("O‘tish chegarasi: 70%");
    await expect(page.getByRole("link", { name: /Kirish va testni boshlash/ })).toBeVisible();
    await page.goto(`/challenge/${SLUG}/test`);
    await expect(page).toHaveURL(/\/login/);
  });

  test("admin: the challenge is open (a fresh database opens it 10 minutes after the migration)", async ({ browser }) => {
    const admin = await browser.newContext();
    const page = await admin.newPage();
    await signIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await page.goto(`/super-admin/challenges/${CHALLENGE_ID}`);
    await expect(page.getByTestId("challenge-time")).toHaveValue("20");
    await expect(page.getByTestId("challenge-xp")).toHaveValue("10");
    await expect(page.getByTestId("question-editor")).toHaveCount(30);
    await page.goto(`/challenge/${SLUG}`);
    await expect(page.getByTestId("timed-quiz-panel")).toBeVisible();
    if ((await page.getByTestId("start-attempt").count()) === 0) {
      await page.goto(`/super-admin/challenges/${CHALLENGE_ID}`);
      await page.waitForLoadState("networkidle");
      const start = page.getByTestId("challenge-start");
      await start.fill("2026-01-01T00:00");
      await expect(start).toHaveValue("2026-01-01T00:00");
      await page.getByTestId("challenge-save").click();
      await expect(page.getByText("Challenge saqlandi")).toBeVisible();
      await page.goto(`/challenge/${SLUG}`);
      await expect(page.getByTestId("start-attempt")).toBeVisible();
    }
    await admin.close();
  });

  test("21/30 passes with 210 XP; answers survive a reload; no correct answers before the end", async ({ browser }) => {
    user = await browser.newContext();
    const page = await user.newPage();
    await registerUser(page, { name: "Challenge Tester", email: testAddress(`challenge-${RUN}`), password: PASSWORD });
    await startTest(page);
    const html = await page.content();
    expect(html).not.toContain("correctIndex");
    for (const q of content.questions) expect(html).not.toContain(q.explanation.slice(0, 40));
    await expect(page.getByTestId("timer")).toHaveText(/^(19|20):\d\d$/);
    await expect(page.getByTestId("question-map").getByRole("button")).toHaveCount(30);

    for (let i = 0; i < 5; i++) {
      await answerShown(page, true);
      await page.getByTestId("next-question").click();
    }
    await page.reload();
    await expect(page.getByTestId("answered-count")).toHaveText("5");
    await expect(page.getByTestId("question-map").locator("[data-answered=true]")).toHaveCount(5);

    await answerAll(page, 21, 5);
    await finishTest(page);
    await expect(page.getByTestId("result-outcome")).toHaveText("Challenge muvaffaqiyatli yakunlandi");
    await expect(page.getByTestId("result-percent")).toHaveText("70%");
    await expect(page.getByTestId("stat-xp")).toContainText("210 XP");
    await expect(page.getByTestId("result-badge")).toBeVisible();
    await expect(page.getByTestId("explanation")).toHaveCount(30);
    await page.goto("/dashboard/challenges");
    await expect(page.getByTestId("xp-total")).toContainText("210");
  });

  test("a retake is practice: 30/30 earns no more XP", async () => {
    const page = await user.newPage();
    await startTest(page);
    await answerAll(page, 30);
    await finishTest(page);
    await expect(page.getByTestId("result-percent")).toHaveText("100%");
    await expect(page.getByTestId("stat-xp")).toContainText("0 XP");
    await expect(page.getByTestId("xp-note")).toContainText("avval berilgan");
    await page.goto("/dashboard/challenges");
    await expect(page.getByTestId("xp-total")).toContainText("210");
  });

  test("the API refuses tampering", async () => {
    const page = await user.newPage();
    await page.goto(`/challenge/${SLUG}`);
    const origin = new URL(page.url()).origin;
    const headers = { Origin: origin };
    const started = await page.request.post(`/api/challenges/${CHALLENGE_ID}/attempts`, { headers });
    expect(started.status()).toBe(200);
    const body = await started.json();
    expect(JSON.stringify(body)).not.toMatch(/correct|explanation/i);
    const answers = `/api/challenges/attempts/${body.attemptId}/answers`;
    await page.goto(`/challenge/${SLUG}/test`);
    const put = page.waitForRequest((r) => r.url().endsWith("/answers"));
    await page.getByTestId("option").first().click();
    const questionId = JSON.parse((await put).postData() ?? "{}").questionId as string;
    expect((await page.request.put(answers, { headers, data: { questionId: "unknown", option: 0 } })).status()).toBe(400);
    expect((await page.request.put(answers, { headers, data: { questionId, option: 9 } })).status()).toBe(400);
    expect((await page.request.put(answers, { headers: { Origin: "https://evil.example" }, data: { questionId, option: 0 } })).status()).toBe(403);
    expect((await page.request.post(`/api/challenges/${CHALLENGE_ID}/submission`, { headers, multipart: { answers: "{}" } })).status()).toBe(409);
    // A client-sent score is ignored: the server grades the attempt (one answer — not passed).
    const finished = await page.request.post(`/api/challenges/attempts/${body.attemptId}/finish`, { headers, data: { score: 100, xp: 300 } });
    expect(finished.status()).toBe(200);
    await page.goto((await finished.json()).resultUrl);
    await expect(page.getByTestId("result-outcome")).toHaveText("Challenge o‘tilmadi");
    await expect(page.getByTestId("stat-xp")).toContainText("0 XP");
    expect((await page.request.put(answers, { headers, data: { questionId, option: 1 } })).status()).toBe(409);
  });
});
