export const STUDENT_OF_MONTH_DISMISSAL_KEY = "neerapace_student_of_month_dismissed_until";
export const STUDENT_OF_MONTH_DISMISSAL_MS = 10 * 60 * 1000;

function getStorage(storage) {
  if (storage) return storage;
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

export function getStudentOfMonthDismissedUntil(storage, now = Date.now()) {
  try {
    const targetStorage = getStorage(storage);
    if (!targetStorage) return 0;
    const dismissedUntil = Number(targetStorage.getItem(STUDENT_OF_MONTH_DISMISSAL_KEY));
    if (!Number.isFinite(dismissedUntil) || dismissedUntil <= now) {
      targetStorage.removeItem(STUDENT_OF_MONTH_DISMISSAL_KEY);
      return 0;
    }
    return dismissedUntil;
  } catch {
    return 0;
  }
}

export function isStudentOfMonthDismissed(storage, now = Date.now()) {
  return getStudentOfMonthDismissedUntil(storage, now) > now;
}

export function persistStudentOfMonthDismissal(storage, now = Date.now()) {
  try {
    const targetStorage = getStorage(storage);
    if (!targetStorage) return false;
    targetStorage.setItem(STUDENT_OF_MONTH_DISMISSAL_KEY, String(now + STUDENT_OF_MONTH_DISMISSAL_MS));
    return true;
  } catch {
    return false;
  }
}
