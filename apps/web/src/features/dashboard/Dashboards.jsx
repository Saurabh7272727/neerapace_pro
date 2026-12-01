import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Badge, Empty, ErrorNote, PageTitle, Spinner } from "../../components/ui.jsx";
import { useSession } from "../../hooks/useSession.js";
import { api } from "../../lib/api.js";
import { StudentPerformanceReport } from "../performance/StudentPerformanceReport.jsx";

function formatAttendanceDate(date) {
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    year: "numeric",
  }).format(new Date(`${date}T00:00:00.000Z`));
}

export function AdminDashboard() {
  const stats = useQuery({ queryKey: ["stats"], queryFn: () => api.get("/stats/admin") });
  const cards = [
    ["Approved players", stats.data?.students],
    ["Waiting on review", stats.data?.pending],
    ["Active batches", stats.data?.activeBatches],
    ["Present today", stats.data?.presentToday],
    ["New enquiries", stats.data?.newEnquiries],
  ];
  return (
    <section>
      <PageTitle title="Office" />
      <h1 className="font-serif text-4xl text-pitch">Academy office</h1>
      <p className="mt-2 text-sm text-ink/70">Admissions, batches and today's attendance in one place.</p>
      {stats.isLoading ? <Spinner /> : null}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(([label, value]) => (
          <article key={label} className="rounded-3xl border border-line bg-paper p-5">
            <p className="text-sm text-ink/60">{label}</p>
            <p className="mt-2 font-serif text-4xl text-pitch">{value ?? "—"}</p>
          </article>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap gap-3 text-sm">
        <Link className="rounded-full bg-pitch px-4 py-2 text-cream" to="/app/admissions">Review admissions</Link>
        <Link className="rounded-full border border-line px-4 py-2" to="/app/attendance">Mark attendance</Link>
      </div>
    </section>
  );
}

export function CoachDashboard() {
  const batches = useQuery({ queryKey: ["batches"], queryFn: () => api.get("/batches") });
  const students = useQuery({ queryKey: ["students"], queryFn: () => api.get("/students") });
  return (
    <section>
      <PageTitle title="Coach" />
      <h1 className="font-serif text-4xl text-pitch">Your squads</h1>
      {batches.isLoading ? <Spinner /> : null}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {(batches.data || []).map((batch) => (
          <article key={batch.id} className="rounded-3xl border border-line bg-paper p-5">
            <Badge>{batch.status}</Badge>
            <h2 className="mt-3 font-serif text-2xl text-pitch">{batch.name}</h2>
            <p className="text-sm text-ink/70">{batch.schedule}</p>
            <p className="mt-2 text-sm">{batch.studentCount} players · {batch.program?.name}</p>
          </article>
        ))}
      </div>
      {!batches.data?.length && !batches.isLoading ? <div className="mt-6"><Empty title="No batch yet" body="The office assigns you to a batch before players appear here." /></div> : null}
      <p className="mt-6 text-sm text-ink/70">{students.data?.length || 0} assigned players. Attendance is read-only for coaches.</p>
    </section>
  );
}

export function StudentDashboard() {
  const session = useSession();
  const profile = session.data?.profile;
  const performance = useQuery({
    queryKey: ["performance", "me"],
    queryFn: () => api.get("/performance/me"),
    enabled: session.data?.status === "active",
  });
  const attendanceListRef = useRef(null);
  const attendance = useInfiniteQuery({
    queryKey: ["my-attendance-history"],
    initialPageParam: null,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ limit: "50" });
      if (pageParam) {
        params.set("beforeDate", pageParam.date);
        params.set("beforeId", pageParam.id);
      }
      return api.getPage(`/attendance/history?${params.toString()}`);
    },
    getNextPageParam: (lastPage) => lastPage.meta.nextCursor || undefined,
    enabled: session.data?.status === "active",
    staleTime: 30_000,
  });
  const attendanceRows = useMemo(
    () => attendance.data?.pages.flatMap((page) => page.data) || [],
    [attendance.data],
  );
  const attendanceVirtualizer = useVirtualizer({
    count: attendanceRows.length + (attendance.hasNextPage ? 1 : 0),
    getScrollElement: () => attendanceListRef.current,
    estimateSize: () => 76,
    overscan: 8,
    getItemKey: (index) => attendanceRows[index]?.id || `attendance-loading-${index}`,
  });
  const virtualAttendanceRows = attendanceVirtualizer.getVirtualItems();
  const lastVisibleAttendanceIndex = virtualAttendanceRows[virtualAttendanceRows.length - 1]?.index ?? -1;
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = attendance;

  useEffect(() => {
    if (
      lastVisibleAttendanceIndex >= attendanceRows.length - 8
      && hasNextPage
      && !isFetchingNextPage
      && !attendance.isFetchNextPageError
    ) {
      fetchNextPage();
    }
  }, [attendance.isFetchNextPageError, attendanceRows.length, fetchNextPage, hasNextPage, isFetchingNextPage, lastVisibleAttendanceIndex]);

  return (
    <section>
      <PageTitle title="Player" />
      <h1 className="font-serif text-4xl text-pitch">{session.data?.name}</h1>
      <div className="mt-4 flex flex-wrap gap-2">
        <Badge>{profile?.admissionStatus || session.data?.status}</Badge>
        {profile?.registrationId ? <Badge tone="gold">{profile.registrationId}</Badge> : null}
      </div>
      {session.data?.status === "pending_approval" ? <p className="mt-4 max-w-xl text-sm">Your email is confirmed. The office still needs to approve the application before a batch is assigned.</p> : null}
      {session.data?.status === "rejected" ? <p className="mt-4 max-w-xl text-sm text-clay">{profile?.reviewNote || "The office did not approve this application."}</p> : null}
      <article className="mt-6 rounded-3xl border border-line bg-paper p-5">
        <h2 className="font-serif text-2xl text-pitch">Batch</h2>
        {profile?.batch ? <p className="mt-2">{profile.batch.name} · {profile.batch.schedule}</p> : <p className="mt-2 text-sm text-ink/70">No batch assigned yet.</p>}
        <p className="mt-2 text-sm">Program: {profile?.program?.name || "—"}</p>
      </article>
      <section className="mt-6 rounded-3xl border border-line bg-paper p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl text-pitch">Attendance history</h2>
            <p className="mt-1 text-sm text-ink/60">Newest dates first. Scroll down to load older records.</p>
          </div>
          {attendanceRows.length ? <span className="text-xs text-ink/55">{attendanceRows.length} loaded</span> : null}
        </div>
        {attendance.isLoading ? <Spinner /> : null}
        {attendance.isError ? <ErrorNote error={attendance.error} /> : null}
        {!attendance.isLoading && !attendance.isError && !attendanceRows.length ? (
          <Empty title="No attendance yet" body="Your attendance records will appear here after the academy marks them." />
        ) : null}
        {attendanceRows.length ? (
          <div
            ref={attendanceListRef}
            className="max-h-[55vh] min-h-32 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-white"
            aria-busy={attendance.isFetchingNextPage}
          >
            <div style={{ height: `${attendanceVirtualizer.getTotalSize()}px`, position: "relative" }}>
              {virtualAttendanceRows.map((virtualRow) => {
                const row = attendanceRows[virtualRow.index];
                if (!row) {
                  return (
                    <div
                      key={virtualRow.key}
                      className="absolute left-0 top-0 w-full px-4 py-5 text-center text-sm text-ink/60"
                      style={{ transform: `translateY(${virtualRow.start}px)` }}
                    >
                      {attendance.isFetchNextPageError ? (
                        <button className="font-medium text-fairway underline" type="button" onClick={() => fetchNextPage()}>
                          Could not load older attendance. Retry
                        </button>
                      ) : attendance.isFetchingNextPage ? "Loading older attendance…" : "Scroll to load older records"}
                    </div>
                  );
                }
                const tone = row.status === "absent" ? "clay" : row.status === "leave" ? "gold" : "pitch";
                return (
                  <article
                    key={virtualRow.key}
                    ref={attendanceVirtualizer.measureElement}
                    data-index={virtualRow.index}
                    className="absolute left-0 top-0 flex w-full items-center justify-between gap-3 border-b border-line/70 px-4 py-3"
                    style={{ transform: `translateY(${virtualRow.start}px)` }}
                  >
                    <div>
                      <p className="font-semibold text-pitch">{formatAttendanceDate(row.date)}</p>
                      <p className="text-xs text-ink/50">{row.date}</p>
                    </div>
                    <Badge tone={tone}>{row.status}</Badge>
                  </article>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>
      <section className="mt-6 rounded-3xl border border-line bg-paper p-4 sm:p-6">
        <div className="mb-4">
          <h2 className="font-serif text-2xl text-pitch">My Performance &amp; Speed</h2>
          <p className="mt-1 text-sm text-ink/60">Your progress across recorded training sessions.</p>
        </div>
        {performance.isLoading ? <div className="grid gap-3 sm:grid-cols-3" aria-label="Loading performance report">
          {[0, 1, 2].map((item) => <div key={item} className="h-24 animate-pulse rounded-2xl bg-white" />)}
        </div> : null}
        {performance.isError ? <ErrorNote error={performance.error} /> : null}
        {performance.data?.totalSessions ? <StudentPerformanceReport report={performance.data} recordsEndpoint="/performance/me" /> : null}
        {!performance.isLoading && !performance.isError && !performance.data?.totalSessions ? (
          <Empty title="Your performance journey starts here" body="No sessions have been logged yet. Your coach will add your speed and training results after practice." />
        ) : null}
      </section>
    </section>
  );
}
