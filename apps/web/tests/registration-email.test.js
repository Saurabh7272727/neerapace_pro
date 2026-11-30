import { expect, it } from "vitest";
import { hasGmailDomain } from "../src/features/auth/registrationEmail.js";

it("accepts only the gmail.com email domain, case-insensitively", () => {
  expect(hasGmailDomain("player@gmail.com")).toBe(true);
  expect(hasGmailDomain("player@GMAIL.COM")).toBe(true);
  expect(hasGmailDomain("player@gamil.com")).toBe(false);
  expect(hasGmailDomain("player@other.com")).toBe(false);
  expect(hasGmailDomain("player@gmail.com.evil.test")).toBe(false);
  expect(hasGmailDomain("gmail.com")).toBe(false);
  expect(hasGmailDomain("@gmail.com")).toBe(false);
});
