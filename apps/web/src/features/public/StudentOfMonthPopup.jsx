import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, imageUrl } from "../../lib/api.js";
import {
  getStudentOfMonthDismissedUntil,
  persistStudentOfMonthDismissal,
} from "./studentOfMonthDismissal.js";

export function StudentOfMonthPopup() {
  const student = useQuery({
    queryKey: ["student-of-month"],
    queryFn: () => api.get("/student-of-month"),
    staleTime: 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  const [dismissed, setDismissed] = useState(() => getStudentOfMonthDismissedUntil() > Date.now());
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const visible = Boolean(student.data && !dismissed);

  useEffect(() => {
    if (dismissed) {
      const dismissedUntil = getStudentOfMonthDismissedUntil();
      const remaining = dismissedUntil - Date.now();
      if (remaining > 0) {
        const timer = window.setTimeout(() => setDismissed(false), remaining);
        return () => window.clearTimeout(timer);
      }
      setDismissed(false);
    }
    return undefined;
  }, [dismissed]);

  useEffect(() => {
    if (!visible) return undefined;
    const previousActiveElement = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    function handleDialogKeyDown(event) {
      if (event.key === "Escape") close();
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll("button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])");
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    window.addEventListener("keydown", handleDialogKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleDialogKeyDown);
      if (previousActiveElement instanceof HTMLElement && previousActiveElement !== document.body && document.contains(previousActiveElement)) {
        previousActiveElement.focus();
      }
    };
  }, [visible]);

  function close() {
    persistStudentOfMonthDismissal();
    setDismissed(true);
  }

  if (!visible || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#03120d]/80 p-3 backdrop-blur-md sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-of-month-title"
        className="relative my-auto grid max-h-[94dvh] w-full max-w-4xl overflow-hidden rounded-[1.75rem] border border-gold/35 bg-[#071b14] shadow-[0_30px_100px_rgba(0,0,0,0.65)] sm:rounded-[2rem] md:grid-cols-[1.05fr_.95fr]"
      >
        <button
          ref={closeButtonRef}
          type="button"
          onClick={close}
          aria-label="Close student of the month"
          className="absolute right-3 top-3 z-10 grid h-11 w-11 place-items-center rounded-full border border-white/30 bg-black/55 text-white shadow-lg backdrop-blur transition hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:right-4 sm:top-4"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path strokeLinecap="round" d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>

        <div className="flex max-h-[48dvh] min-h-0 items-center justify-center bg-black/20 p-3 sm:p-5 md:max-h-[82dvh] md:p-6">
          <img
            src={imageUrl(student.data.imageUrl, 1200)}
            alt={`Student of the month: ${student.data.studentName}`}
            decoding="async"
            className="max-h-[44dvh] w-full rounded-2xl object-contain md:max-h-[76dvh]"
          />
        </div>

        <div className="relative flex min-h-0 flex-col justify-center overflow-y-auto p-5 text-cream sm:p-8 md:p-10">
          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-gold sm:text-xs">
            Neera Pace · Monthly spotlight
          </p>
          <h2 id="student-of-month-title" className="mt-3 font-serif text-3xl leading-tight text-white sm:mt-4 sm:text-4xl lg:text-5xl">
            Student of the month
          </h2>
          <div className="mt-5 h-px w-16 bg-gold/70" />
          <p className="mt-5 break-words font-serif text-2xl text-gold sm:text-3xl">
            {student.data.studentName}
          </p>
          {student.data.caption ? (
            <p className="mt-3 max-w-md text-sm leading-6 text-cream/75 sm:text-base sm:leading-7">
              {student.data.caption}
            </p>
          ) : null}
          <button
            type="button"
            onClick={close}
            className="mt-7 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-gold px-6 py-3 text-sm font-bold text-pitch transition hover:bg-[#e8ca78] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:w-fit"
          >
            Continue to website
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
