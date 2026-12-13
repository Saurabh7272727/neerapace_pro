import { describe, expect, it } from "vitest";
import {
  getStudentOfMonthDismissedUntil,
  isStudentOfMonthDismissed,
  persistStudentOfMonthDismissal,
  STUDENT_OF_MONTH_DISMISSAL_KEY,
  STUDENT_OF_MONTH_DISMISSAL_MS,
} from "../src/features/public/studentOfMonthDismissal.js";

function createStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

describe("student of the month dismissal", () => {
  it("persists the dismissal until ten minutes have passed", () => {
    const storage = createStorage();
    const now = 1_000_000;

    expect(persistStudentOfMonthDismissal(storage, now)).toBe(true);
    expect(storage.getItem(STUDENT_OF_MONTH_DISMISSAL_KEY)).toBe(String(now + STUDENT_OF_MONTH_DISMISSAL_MS));
    expect(isStudentOfMonthDismissed(storage, now + STUDENT_OF_MONTH_DISMISSAL_MS - 1)).toBe(true);
    expect(isStudentOfMonthDismissed(storage, now + STUDENT_OF_MONTH_DISMISSAL_MS)).toBe(false);
    expect(storage.getItem(STUDENT_OF_MONTH_DISMISSAL_KEY)).toBeNull();
  });

  it("clears malformed stored expiry values", () => {
    const storage = createStorage();
    storage.setItem(STUDENT_OF_MONTH_DISMISSAL_KEY, "not-a-timestamp");

    expect(getStudentOfMonthDismissedUntil(storage, 1_000_000)).toBe(0);
    expect(storage.getItem(STUDENT_OF_MONTH_DISMISSAL_KEY)).toBeNull();
  });
});
