import assert from "node:assert/strict";
import type { Page } from "playwright-core";

// The browser evidence workflow needs a populated page without sending a sign-in request.
export const path = "/login";

export async function check(page: Page) {
  const email = page.locator('input[type="email"]');
  await email.fill("student@example.invalid");
  await email.blur();
  assert.equal(await email.inputValue(), "student@example.invalid");
}
