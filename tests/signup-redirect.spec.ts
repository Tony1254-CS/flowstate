import { expect, test, type Page } from "@playwright/test";

type SignupRole = "student" | "teacher";

async function switchToSignup(page: Page) {
  await page.goto("/auth");
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if ((await page.locator("body").innerText()).includes("Create your account")) {
      return;
    }
    await page.locator("button").filter({ hasText: "New here? Create an account" }).click();
    await page.waitForTimeout(500);
  }
  await expect(page.getByText("Create your account")).toBeVisible();
}

async function signUpAs(page: Page, role: SignupRole) {
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `flowstate.smoke.${role}.${stamp}@gmail.com`;

  await switchToSignup(page);
  await page.locator("button").filter({ hasText: role === "teacher" ? "I'm a Teacher" : "I'm a Student" }).click();

  const displayName = page.getByPlaceholder("Display name");
  if (await displayName.isVisible().catch(() => false)) {
    await displayName.fill(`Smoke ${role}`);
  }

  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByPlaceholder("Password (min 6 chars)").fill("SmokeTest123!");
  await page.locator('form button[type="submit"]').click();

  const expectedPath = role === "teacher" ? /\/teacher\/?$/ : /\/learn\/?$/;
  await expect(page).toHaveURL(expectedPath, { timeout: 30_000 });
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await expect(page).not.toHaveURL(/\/onboarding/);
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await expect(page.getByText("Welcome to FlowState")).toHaveCount(0);

  if (role === "teacher") {
    await expect(page.getByText("Teacher command center")).toBeVisible();
    await expect(page.getByText("Courses").first()).toBeVisible();
  } else {
    await expect(page.getByText("Learner dashboard")).toBeVisible();
    await expect(page.getByText("Learn").first()).toBeVisible();
  }
}

test.describe("fresh signup redirects", () => {
  test("student signup lands on learner dashboard without onboarding", async ({ page }) => {
    await signUpAs(page, "student");
  });

  test("teacher signup lands on teacher dashboard without onboarding", async ({ page }) => {
    await signUpAs(page, "teacher");
  });
});