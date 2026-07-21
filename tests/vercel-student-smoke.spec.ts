import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * Student-focused end-to-end smoke test against a deployed environment.
 *
 *   SMOKE_BASE_URL=https://flowstate12.vercel.app npx playwright test tests/vercel-student-smoke.spec.ts
 *
 * Covers surfaces skipped by the general E2E:
 *   1. Teacher setup (minimal): signup → classroom → publish → lesson → transaction ID
 *   2. Student signup → auto-lands on /learn (no onboarding)
 *   3. Student search + join with transaction ID → enrolled
 *   4. Sign out returns to /auth
 *   5. Existing-student LOGIN goes straight to /learn (remembers role, no onboarding)
 *   6. Learner dashboard shows the enrolled classroom (not stuck on Loading…)
 *   7. Open enrolled classroom → lessons visible
 *   8. Open lesson → content renders (no fatal error)
 *   9. Review tab loads
 *  10. Sign out
 */

test.describe.configure({ mode: "serial" });

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const TEACHER_EMAIL = `flowstate.student-smoke.teacher.${RUN_ID}@gmail.com`;
const STUDENT_EMAIL = `flowstate.student-smoke.student.${RUN_ID}@gmail.com`;
const PASSWORD = "SmokeTest123!";
const CLASSROOM_TITLE = `Student Smoke Classroom ${RUN_ID}`;
const LESSON_TITLE = `Student Smoke Lesson ${RUN_ID}`;
const LESSON_BODY =
  "This lesson body is deliberately long enough to satisfy the twenty character minimum on the text lesson form.";
const TRANSACTION_ID = `SMK-STU-${RUN_ID}`.toUpperCase();

async function newPage(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  return { context, page };
}

async function expectNoFatalUi(page: Page) {
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("Invalid classroom link");
}

async function expectNotStuckLoading(page: Page) {
  await expect
    .poll(async () => (await page.locator("body").innerText()).trim(), {
      message: "page should not remain stuck on a loading-only screen",
      timeout: 20_000,
    })
    .not.toMatch(/^Loading…?$/i);
  await expectNoFatalUi(page);
}

async function switchToSignup(page: Page) {
  await page.goto("/auth");
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if ((await page.locator("body").innerText()).includes("Create your account")) return;
    await page.locator("button").filter({ hasText: "New here? Create an account" }).click();
    await page.waitForTimeout(400);
  }
  await expect(page.getByText("Create your account")).toBeVisible();
}

async function signUp(page: Page, role: "student" | "teacher", email: string) {
  await switchToSignup(page);
  await page.locator("button").filter({ hasText: role === "teacher" ? "I'm a Teacher" : "I'm a Student" }).click();

  const displayName = page.getByPlaceholder("Display name");
  if (await displayName.isVisible().catch(() => false)) {
    await displayName.fill(`Smoke ${role} ${RUN_ID.slice(-4)}`);
  }

  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByPlaceholder("Password (min 6 chars)").fill(PASSWORD);
  await page.locator('form button[type="submit"]').click();

  const expectedPath = role === "teacher" ? /\/teacher\/?$/ : /\/learn\/?$/;
  await expect(page).toHaveURL(expectedPath, { timeout: 45_000 });
  await expect(page).not.toHaveURL(/\/onboarding/);
  await expectNotStuckLoading(page);
}

async function signIn(page: Page, email: string) {
  await page.goto("/auth");
  // Ensure we are on the sign-in form, not signup.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if ((await page.locator("body").innerText()).includes("Welcome back")
      || await page.getByPlaceholder("you@example.com").isVisible().catch(() => false)) break;
    await page.waitForTimeout(300);
  }
  // If signup form is showing, toggle back.
  if ((await page.locator("body").innerText()).includes("Create your account")) {
    await page.locator("button").filter({ hasText: /Have an account\?|Sign in/i }).first().click();
    await page.waitForTimeout(400);
  }
  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByPlaceholder(/Password/i).first().fill(PASSWORD);
  await page.locator('form button[type="submit"]').click();
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: /^Sign out$/ }).click();
  await expect(page).toHaveURL(/\/auth\/?$/, { timeout: 15_000 });
}

let capturedCourseId: string | null = null;

test("teacher setup (create classroom + lesson + transaction id)", async ({ browser }) => {
  const { page, context } = await newPage(browser);
  await signUp(page, "teacher", TEACHER_EMAIL);
  await expect(page.getByText("Teacher command center")).toBeVisible();

  await page.getByRole("button", { name: /New classroom/i }).click();
  await page.getByPlaceholder(/Classroom name/i).fill(CLASSROOM_TITLE);
  await page.getByPlaceholder("Subject").fill("Smoke Subject");
  await page.getByPlaceholder("Level").fill("Smoke Level");
  await page.getByRole("button", { name: /Create classroom/i }).click();

  await expect(page).toHaveURL(/\/teacher\/courses\/[0-9a-f-]{36}/i, { timeout: 30_000 });
  capturedCourseId = new URL(page.url()).pathname.split("/").pop() ?? null;
  expect(capturedCourseId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  await expect(page.getByRole("heading", { name: CLASSROOM_TITLE })).toBeVisible({ timeout: 20_000 });

  const publishBtn = page.getByRole("button", { name: /^Publish$/ });
  if (await publishBtn.isVisible().catch(() => false)) {
    await publishBtn.click();
    await expect(page.getByRole("button", { name: /^Unpublish$/ })).toBeVisible({ timeout: 15_000 });
  }

  await page.getByRole("button", { name: "Lessons" }).click();
  await page.getByRole("button", { name: /Add lesson|New lesson|\+/i }).first().click();
  await page.getByPlaceholder("Lesson title").fill(LESSON_TITLE);
  await page.getByPlaceholder(/Paste your lesson content/i).fill(LESSON_BODY);
  const lessonForm = page.locator("form").filter({ has: page.getByPlaceholder(/Paste your lesson content/i) });
  await lessonForm.getByRole("button", { name: /^Add lesson$/ }).click();
  await expect(page.getByText(LESSON_TITLE)).toBeVisible({ timeout: 30_000 });

  await page.getByRole("button", { name: /Payments \/ Requests/i }).click();
  await page.getByPlaceholder(/Paste transaction ID manually/i).fill(TRANSACTION_ID);
  await page.getByRole("button", { name: /^Add$/ }).click();
  await expect(page.getByText(TRANSACTION_ID)).toBeVisible({ timeout: 15_000 });

  await context.close();
});

test("student: signup, join, sign out, sign back in, browse, review, sign out", async ({ browser }) => {
  expect(capturedCourseId).not.toBeNull();

  const first = await newPage(browser);
  const page = first.page;

  // 1. Signup → /learn without onboarding
  await signUp(page, "student", STUDENT_EMAIL);
  await expect(page).toHaveURL(/\/learn\/?$/);
  await expect(page).not.toHaveURL(/\/onboarding/);
  await expect(page.getByText(/Learner dashboard/i).first()).toBeVisible();

  // 2. Join classroom via transaction ID
  await page.getByRole("button", { name: /Join classroom/i }).first().click();
  await page.getByPlaceholder(/Search teacher name or classroom/i).fill(CLASSROOM_TITLE);
  await page.getByRole("button", { name: /^Search$/ }).click();
  await page.getByRole("button", { name: new RegExp(CLASSROOM_TITLE) }).click({ timeout: 15_000 });
  await page.getByRole("button", { name: /I have a transaction ID/i }).click();
  await page.getByPlaceholder(/Payment transaction ID/i).fill(TRANSACTION_ID);
  await page.getByRole("button", { name: /Submit request/i }).click();
  await expect(page.getByText(CLASSROOM_TITLE).first()).toBeVisible({ timeout: 30_000 });

  // 3. Sign out → /auth
  await signOut(page);
  await first.context.close();

  // 4. Sign in as EXISTING student → straight to /learn (no onboarding)
  const second = await newPage(browser);
  const page2 = second.page;
  await signIn(page2, STUDENT_EMAIL);
  await expect(page2).toHaveURL(/\/learn\/?$/, { timeout: 30_000 });
  await expect(page2).not.toHaveURL(/\/onboarding/);
  await expectNotStuckLoading(page2);

  // 5. Dashboard shows enrolled classroom
  await expect(page2.getByText(CLASSROOM_TITLE).first()).toBeVisible({ timeout: 20_000 });

  // 6. Open classroom detail
  await page2.getByText(CLASSROOM_TITLE).first().click();
  await expect(page2).toHaveURL(/\/learn\/classrooms\/[0-9a-f-]{36}/i, { timeout: 15_000 });
  await expectNotStuckLoading(page2);
  await expect(page2.getByRole("heading", { name: CLASSROOM_TITLE })).toBeVisible({ timeout: 15_000 });

  // 7. Open a lesson
  await page2.getByText(LESSON_TITLE).first().click();
  await expect(page2).toHaveURL(/\/learn\/lessons\/[0-9a-f-]{36}/i, { timeout: 15_000 });
  await expectNotStuckLoading(page2);
  await expect(page2.getByText(LESSON_TITLE).first()).toBeVisible({ timeout: 15_000 });

  // 8. Review page loads
  await page2.goto("/learn/review");
  await expectNotStuckLoading(page2);
  await expect(page2.locator("body")).not.toContainText("Something went wrong");

  // 9. Sign out
  await page2.goto("/learn");
  await signOut(page2);

  await second.context.close();
});
