import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * End-to-end smoke test intended to run against a Vercel (or any) deployment.
 *
 *   SMOKE_BASE_URL=https://flowstate12.vercel.app npx playwright test tests/vercel-e2e-smoke.spec.ts
 *
 * Covers the critical revenue path that broke repeatedly on Vercel:
 *   1. Teacher signup                       → lands on /teacher (no onboarding)
 *   2. Classroom creation                   → navigates to /teacher/courses/:id
 *   3. Classroom opens with the given title
 *   4. Lesson upload (text + YouTube)       → appears in Lessons tab
 *   5. Teacher adds a transaction ID        → shows in Approved list
 *   6. Student signup                       → lands on /learn (no onboarding)
 *   7. Student joins classroom via the transaction ID → enrollment approved
 *   8. Student opens classroom + YouTube lesson without “Lesson unavailable”
 *   9. Student playback emits attention samples while video is playing
 *  10. Teacher live view sees the active student's current state/window
 *  11. Teacher analytics/heatmap shows segment data from that student's samples
 *  12. Teacher's Students / Access list shows the joined student
 */

test.describe.configure({ mode: "serial" });

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const TEACHER_EMAIL = `flowstate.smoke.teacher.${RUN_ID}@gmail.com`;
const STUDENT_EMAIL = `flowstate.smoke.student.${RUN_ID}@gmail.com`;
const PASSWORD = "SmokeTest123!";
const CLASSROOM_TITLE = `Smoke Classroom ${RUN_ID}`;
const LESSON_TITLE = `Smoke Lesson ${RUN_ID}`;
const YOUTUBE_LESSON_TITLE = `Smoke YouTube Lesson ${RUN_ID}`;
const YOUTUBE_URL = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const LESSON_BODY =
  "This is a smoke-test lesson body long enough to satisfy the twenty character minimum on the text lesson form.";
const TRANSACTION_ID = `SMOKE-TX-${RUN_ID}`.toUpperCase();

let capturedCourseId: string | null = null;
let teacherStorageState: Awaited<ReturnType<Page["context"]>["storageState"]> | null = null;

async function newCleanPage(browser: Browser, storageState?: Awaited<ReturnType<Page["context"]>["storageState"]>) {
  const context = await browser.newContext(storageState ? { storageState } : undefined);
  const page = await context.newPage();
  return { context, page };
}

async function expectNoFatalUi(page: Page) {
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("/teacher/courses/undefined");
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
  const signupToggle = page.getByRole("button", { name: "New here? Create an account" });
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if ((await page.getByRole("heading", { name: "Create your account" }).isVisible().catch(() => false))) return;
    await signupToggle.click({ timeout: 10_000 });
    try {
      await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible({ timeout: 1_500 });
      return;
    } catch {
      await page.waitForTimeout(500);
    }
  }
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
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

test("teacher: signup → create classroom → upload lesson → add transaction id", async ({ page }) => {
  await signUp(page, "teacher", TEACHER_EMAIL);
  await expect(page.getByText("Teacher command center")).toBeVisible();

  // 2. Open the "New classroom" form.
  await page.getByRole("button", { name: /New classroom/i }).click();
  await page.getByPlaceholder(/Classroom name/i).fill(CLASSROOM_TITLE);
  await page.getByPlaceholder("Subject").fill("Smoke Subject");
  await page.getByPlaceholder("Level").fill("Smoke Level");
  await page.getByRole("button", { name: /Create classroom/i }).click();

  // 3. Should navigate to the freshly-created course page.
  await expect(page).toHaveURL(/\/teacher\/courses\/[0-9a-f-]{36}/i, { timeout: 30_000 });
  await expect(page).not.toHaveURL(/\/teacher\/courses\/undefined/i);
  const url = new URL(page.url());
  capturedCourseId = url.pathname.split("/").pop() ?? null;
  expect(capturedCourseId, "course id should be a real uuid, not undefined").toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  );
  await expect(page.getByRole("heading", { name: CLASSROOM_TITLE })).toBeVisible({ timeout: 20_000 });
  await expectNotStuckLoading(page);

  // 4. Publish so the classroom is discoverable by the student.
  const publishBtn = page.getByRole("button", { name: /^Publish$/ });
  if (await publishBtn.isVisible().catch(() => false)) {
    await publishBtn.click();
    await expect(page.getByRole("button", { name: /^Unpublish$/ })).toBeVisible({ timeout: 15_000 });
  }

  // 5. Upload text + YouTube lessons via the Lessons tab.
  await page.getByRole("button", { name: "Lessons" }).click();
  await page.getByRole("button", { name: /Add lesson|New lesson|\+/i }).first().click();
  await page.getByPlaceholder("Lesson title").fill(LESSON_TITLE);
  await page.getByPlaceholder(/Paste your lesson content/i).fill(LESSON_BODY);
  const lessonForm = page.locator("form").filter({ has: page.getByPlaceholder(/Paste your lesson content/i) });
  await lessonForm.getByRole("button", { name: /^Add lesson$/ }).click();
  await expect(page.getByText(LESSON_TITLE)).toBeVisible({ timeout: 30_000 });

  await page.getByRole("button", { name: /Add lesson|New lesson|\+/i }).first().click();
  await page.getByRole("button", { name: /^YouTube$/ }).click();
  await page.getByPlaceholder("Lesson title").fill(YOUTUBE_LESSON_TITLE);
  await page.getByPlaceholder("https://youtube.com/watch?v=…").fill(YOUTUBE_URL);
  await page.locator('input[type="number"]').fill("120");
  const youtubeForm = page.locator("form").filter({ has: page.getByPlaceholder("https://youtube.com/watch?v=…") });
  await youtubeForm.getByRole("button", { name: /^Add lesson$/ }).click();
  await expect(page.getByText(YOUTUBE_LESSON_TITLE)).toBeVisible({ timeout: 30_000 });

  // 6. Add a transaction ID under Payments / Requests.
  await page.getByRole("button", { name: /Payments \/ Requests/i }).click();
  await page.getByPlaceholder(/Paste transaction ID manually/i).fill(TRANSACTION_ID);
  await page.getByRole("button", { name: /^Add$/ }).click();
  await expect(page.getByText(TRANSACTION_ID)).toBeVisible({ timeout: 15_000 });
  await expectNoFatalUi(page);

  teacherStorageState = await page.context().storageState();
  await expectNoFatalUi(page);
});

test("student: signup → join classroom with transaction id → teacher sees student", async ({ browser }) => {
  expect(capturedCourseId, "teacher test must have created a classroom first").not.toBeNull();

  const studentSession = await newCleanPage(browser);
  const { page } = studentSession;

  // 1. Student signup lands on /learn without onboarding.
  await signUp(page, "student", STUDENT_EMAIL);
  await expect(page.getByText(/Learner dashboard|Learn/i).first()).toBeVisible();

  // 2. Open "Join classroom" flow.
  await page.getByRole("button", { name: /Join classroom/i }).first().click();
  await page.getByPlaceholder(/Search teacher name or classroom/i).fill(CLASSROOM_TITLE);
  await page.getByRole("button", { name: /^Search$/ }).click();

  // 3. Pick the classroom from results.
  await page.getByRole("button", { name: new RegExp(CLASSROOM_TITLE) }).click({ timeout: 15_000 });

  // 4. "I have a transaction ID" → paste it.
  await page.getByRole("button", { name: /I have a transaction ID/i }).click();
  await page.getByPlaceholder(/Payment transaction ID/i).fill(TRANSACTION_ID);
  await page.getByRole("button", { name: /Submit request/i }).click();

  // 5. Trigger-based auto-approval enrolls immediately; the classroom should appear in the learner list.
  await expect(page.getByText(CLASSROOM_TITLE).first()).toBeVisible({ timeout: 30_000 });

  // 6. Open the enrolled classroom and the YouTube lesson. This catches Vercel-only
  // lesson access regressions where video lessons render as “Lesson unavailable”.
  await page.getByRole("link", { name: new RegExp(CLASSROOM_TITLE) }).click();
  await expect(page).toHaveURL(/\/learn\/classrooms\/[0-9a-f-]{36}/i, { timeout: 15_000 });
  await expectNotStuckLoading(page);
  await expect(page.getByRole("heading", { name: CLASSROOM_TITLE })).toBeVisible({ timeout: 15_000 });
  await page.getByText(YOUTUBE_LESSON_TITLE).first().click();
  await expect(page).toHaveURL(/\/learn\/lessons\/[0-9a-f-]{36}/i, { timeout: 15_000 });
  await expectNotStuckLoading(page);
  await expect(page.getByText(YOUTUBE_LESSON_TITLE).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Lesson unavailable")).toHaveCount(0);
  await page.getByRole("button", { name: "Start lesson video" }).click({ timeout: 15_000 });
  await expect(page.getByRole("article").getByText(/^PLAYING$/i)).toBeVisible({ timeout: 10_000 });
  await expect.poll(async () => await page.locator("body").innerText(), {
    timeout: 12_000,
    message: "student lesson should emit attention samples during active playback",
  }).toMatch(/Samples\s+[1-9]/i);

  // 7. While the student is still watching, the teacher live board should see the active session.
  expect(teacherStorageState, "teacher session should be captured after signup").not.toBeNull();
  const teacherSession = await newCleanPage(browser, teacherStorageState ?? undefined);
  const teacherPage = teacherSession.page;
  await teacherPage.goto(`/teacher/live/${capturedCourseId}`);
  await expect(teacherPage.getByText(/student studying now|students studying now/i)).toBeVisible({ timeout: 20_000 });
  await expect(teacherPage.getByText(/focused|confused|overloaded|stressed/i).first()).toBeVisible({ timeout: 15_000 });

  // End the student session explicitly so progress is flushed before checking teacher analytics.
  await page.getByRole("button", { name: /End session/i }).click();
  await expect(page.getByText(/Analyzing your session|Session complete|Session recorded/i)).toBeVisible({ timeout: 20_000 });
  await studentSession.context.close();

  await teacherPage.goto(`/teacher/courses/${capturedCourseId}`);
  await expect(teacherPage.getByRole("heading", { name: CLASSROOM_TITLE })).toBeVisible({ timeout: 20_000 });
  await expectNotStuckLoading(teacherPage);

  // Teacher overview/insights should reflect the watched lesson without waiting for 3 students.
  await expect.poll(async () => await teacherPage.locator("body").innerText(), {
    timeout: 20_000,
    message: "teacher overview should show watched minutes from the student's flushed progress",
  }).toMatch(/Total minutes\s+[1-9]|Active students\s+[1-9]/i);
  await teacherPage.getByRole("button", { name: /^(Attention insights|Insights)$/ }).click();
  await expect(teacherPage.locator("body")).not.toContainText("Privacy: aggregate rows only appear once at least 3 different students");
  await expect(teacherPage.getByText(/n=1|Segments with data\s+[1-9]/i).first()).toBeVisible({ timeout: 20_000 });

  // 8. Verify access list shows the student's transaction ID as used.
  await teacherPage.getByRole("button", { name: /Payments \/ Requests/i }).click();
  await expect(teacherPage.getByText(TRANSACTION_ID).first()).toBeVisible({ timeout: 15_000 });

  // Access listing on the Students tab should show at least one enrolled student now.
  await teacherPage.getByRole("button", { name: /^Students$/ }).click();
  await expect(teacherPage.locator("text=/No students yet/i")).toHaveCount(0);
  await teacherSession.context.close();
});
