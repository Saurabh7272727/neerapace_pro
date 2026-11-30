import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Badge, Button, Empty, ErrorNote, PageTitle, Spinner, inputClass } from "../../components/ui.jsx";
import { api } from "../../lib/api.js";
import { StudentContactActions } from "./StudentContactActions.jsx";
import { StudentDetailGrid, StudentDetailPortal } from "./StudentDetailPortal.jsx";
import { admissionsPagePath } from "./admissionsQuery.js";

export function AdmissionsPage() {
  const queryClient = useQueryClient();
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedAdmissionId, setSelectedAdmissionId] = useState("");
  const listRef = useRef(null);
  const admissions = useInfiniteQuery({
    queryKey: ["admissions", filter, search],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.getPage(admissionsPagePath(pageParam, search, filter)),
    getNextPageParam: (lastPage) => (
      lastPage.meta.page * lastPage.meta.limit < lastPage.meta.total
        ? lastPage.meta.page + 1
        : undefined
    ),
  });
  const decision = useMutation({
    mutationFn: ({ userId, decision: choice, note }) => api.post(`/admissions/${userId}/decision`, { decision: choice, note }),
    onSuccess: async () => {
      await Promise.all(["admissions", "students", "stats"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
      setError(null);
      setSelectedAdmissionId("");
    },
    onError: setError,
  });
  const removeStudent = useMutation({
    mutationFn: (userId) => api.del(`/students/${userId}`),
    onSuccess: async () => {
      await Promise.all(["admissions", "students", "stats"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
      setError(null);
      setSelectedAdmissionId("");
    },
    onError: setError,
  });
  const applications = admissions.data?.pages.flatMap((page) => page.data) || [];
  const meta = admissions.data?.pages[0]?.meta;
  const totalApplications = meta?.counts?.all ?? meta?.total ?? 0;
  const matchingApplications = meta?.total ?? 0;
  const selectedAdmission = applications.find((student) => student.userId === selectedAdmissionId) || null;
  const virtualizer = useVirtualizer({
    count: applications.length + (admissions.hasNextPage ? 1 : 0),
    getScrollElement: () => listRef.current,
    estimateSize: () => 168,
    overscan: 8,
    getItemKey: (index) => applications[index]?.id || `admissions-loading-${index}`,
  });
  const virtualRows = virtualizer.getVirtualItems();
  const lastVirtualIndex = virtualRows[virtualRows.length - 1]?.index ?? -1;

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [filter, search]);

  useEffect(() => {
    if (
      admissions.hasNextPage
      && !admissions.isFetchingNextPage
      && lastVirtualIndex >= applications.length - 5
    ) {
      void admissions.fetchNextPage();
    }
  }, [admissions.fetchNextPage, admissions.hasNextPage, admissions.isFetchingNextPage, applications.length, lastVirtualIndex]);

  return (
    <section>
      <PageTitle title="Admissions" />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl text-pitch">Admissions</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink/70">Review new player registrations. Applicants can be approved once they verify their email; approval opens their player dashboard.</p>
        </div>
        <Button variant="ghost" onClick={() => admissions.refetch()} disabled={admissions.isFetching}>
          {admissions.isFetching ? "Refreshing…" : "Refresh"}
        </Button>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <button type="button" onClick={() => { setFilter("all"); setSelectedAdmissionId(""); }} className={`rounded-2xl border p-4 text-left ${filter === "all" ? "border-pitch bg-pitch text-cream" : "border-line bg-paper text-pitch"}`}>
          <span className="block text-2xl font-semibold">{totalApplications}</span><span className="text-sm opacity-75">All matching applications</span>
        </button>
        <button type="button" onClick={() => { setFilter("review"); setSelectedAdmissionId(""); }} className={`rounded-2xl border p-4 text-left ${filter === "review" ? "border-pitch bg-pitch text-cream" : "border-line bg-paper text-pitch"}`}>
          <span className="block text-2xl font-semibold">{meta?.counts?.review ?? 0}</span><span className="text-sm opacity-75">Ready for review</span>
        </button>
        <button type="button" onClick={() => { setFilter("email"); setSelectedAdmissionId(""); }} className={`rounded-2xl border p-4 text-left ${filter === "email" ? "border-pitch bg-pitch text-cream" : "border-line bg-paper text-pitch"}`}>
          <span className="block text-2xl font-semibold">{meta?.counts?.email ?? 0}</span><span className="text-sm opacity-75">Waiting for email</span>
        </button>
      </div>
      <div className="mt-5">
        <input className={inputClass} value={search} onChange={(event) => { setSearch(event.target.value); setSelectedAdmissionId(""); }} placeholder="Search name, email or registration ID" aria-label="Search admissions" />
      </div>
      <p className="mt-2 text-xs text-ink/60">Counts use all matching applications. Scroll the list to load more records.</p>
      <ErrorNote error={error} />
      <ErrorNote error={admissions.error} />
      {admissions.isLoading ? <Spinner /> : null}
      <div ref={listRef} className="mt-6 max-h-[70vh] overflow-y-auto overscroll-contain" aria-busy={admissions.isFetchingNextPage}>
        <div style={{ height: `${virtualizer.getTotalSize()}px`, position: "relative" }}>
          {virtualRows.map((virtualRow) => {
            const student = applications[virtualRow.index];
            if (!student) {
              return (
                <div
                  key={virtualRow.key}
                  ref={virtualizer.measureElement}
                  data-index={virtualRow.index}
                  style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${virtualRow.start}px)` }}
                  className="py-4 text-center text-sm text-ink/60"
                >
                  {admissions.isFetchNextPageError ? "Could not load more applications." : "Loading more applications…"}
                </div>
              );
            }
            return (
              <div
                key={virtualRow.key}
                ref={virtualizer.measureElement}
                data-index={virtualRow.index}
                style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${virtualRow.start}px)` }}
                className="pb-3"
              >
                <article className="rounded-3xl border border-line bg-paper p-5">
                  <button type="button" aria-haspopup="dialog" onClick={() => { setError(null); setSelectedAdmissionId(student.userId); }} className="block w-full rounded-2xl p-2 text-left transition hover:bg-white/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pitch">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-serif text-2xl text-pitch">{student.name}</span>
                      <Badge>{student.admissionStatus}</Badge>
                      <Badge tone="gold">{student.registrationId}</Badge>
                    </span>
                    <span className="mt-2 block break-all text-sm text-ink/70">{student.email || "No email provided"}{student.program?.name ? ` · ${student.program.name}` : ""}</span>
                    <span className="mt-2 block text-xs font-semibold text-fairway">View full application</span>
                  </button>
                  <dl className="hidden">
                    <div><dt className="font-semibold text-ink/60">Email</dt><dd className="break-all">{student.email || "Not provided"}</dd></div>
                    <div><dt className="font-semibold text-ink/60">Phone</dt><dd>{student.phone || "Not provided"}</dd></div>
                    <div><dt className="font-semibold text-ink/60">Date of birth</dt><dd>{student.dateOfBirth ? new Date(student.dateOfBirth).toLocaleDateString() : "Not provided"}</dd></div>
                    <div><dt className="font-semibold text-ink/60">Gender</dt><dd>{student.gender || "Not provided"}</dd></div>
                    <div><dt className="font-semibold text-ink/60">Home address</dt><dd className="break-words">{student.address || "Not provided"}</dd></div>
                    <div><dt className="font-semibold text-ink/60">Program</dt><dd>{student.program?.name || "—"}</dd></div>
                    <div><dt className="font-semibold text-ink/60">Guardian</dt><dd>{student.guardianName || "Not provided"}</dd></div>
                    <div><dt className="font-semibold text-ink/60">Guardian phone</dt><dd>{student.guardianPhone || "Not provided"}</dd></div>
                    <div><dt className="font-semibold text-ink/60">Guardian email</dt><dd className="break-all">{student.guardianEmail || "Not provided"}</dd></div>
                    <div><dt className="font-semibold text-ink/60">Account status</dt><dd>{student.status || "—"}</dd></div>
                  </dl>
                  <div className="hidden"><StudentContactActions student={student} />{student.reviewNote}</div>
                  {student.status === "pending_email" ? (
                    <p className="mt-3 rounded-xl bg-gold/15 px-3 py-2 text-sm text-pitch">Waiting for the applicant to verify their email. Approval is available after verification.</p>
                  ) : null}
                  {student.status !== "pending_email" && !["approved", "rejected"].includes(student.admissionStatus) ? (
                    <div className="hidden">
                      <Button disabled={decision.isPending} onClick={() => decision.mutate({ userId: student.userId, decision: "approved", note: "" })}>
                        {decision.isPending && decision.variables?.userId === student.userId && decision.variables.decision === "approved" ? "Approving…" : "Approve"}
                      </Button>
                      <Button variant="danger" disabled={decision.isPending} onClick={() => decision.mutate({ userId: student.userId, decision: "rejected", note: "Please contact the office if you want to reapply." })}>
                        {decision.isPending && decision.variables?.userId === student.userId && decision.variables.decision === "rejected" ? "Rejecting…" : "Reject"}
                      </Button>
                    </div>
                  ) : null}
                </article>
              </div>
            );
          })}
        </div>
      </div>
      {admissions.isFetchNextPageError ? <div className="mt-3 flex items-center justify-between gap-3"><ErrorNote error={admissions.error} /><Button variant="ghost" onClick={() => admissions.fetchNextPage()}>Retry loading</Button></div> : null}
      {meta ? <p className="mt-3 text-sm text-ink/60">Loaded {applications.length} of {matchingApplications} matching applications{admissions.hasNextPage ? " · scroll down to load more" : ""}.</p> : null}
      <StudentDetailPortal
        open={Boolean(selectedAdmission)}
        title={selectedAdmission?.name || "Application details"}
        eyebrow={selectedAdmission?.registrationId || "Admission record"}
        onClose={() => setSelectedAdmissionId("")}
        footer={selectedAdmission && (
          selectedAdmission.status === "pending_email"
          || selectedAdmission.admissionStatus === "rejected"
          || !["approved", "rejected"].includes(selectedAdmission.admissionStatus)
        ) ? <>
          {selectedAdmission.status === "pending_email" || selectedAdmission.admissionStatus === "rejected" ? (
            <Button
              variant="danger"
              disabled={removeStudent.isPending}
              onClick={() => {
                const subject = selectedAdmission.admissionStatus === "rejected" ? "rejected student" : "student";
                if (!window.confirm(`Permanently delete this ${subject} and their profile, attendance, notifications and chat data? This cannot be undone.`)) return;
                removeStudent.mutate(selectedAdmission.userId);
              }}
            >
              {removeStudent.isPending ? "Deleting…" : "Permanently delete"}
            </Button>
          ) : null}
          {selectedAdmission.status !== "pending_email" && selectedAdmission.admissionStatus !== "approved" ? <>
            {selectedAdmission.admissionStatus !== "rejected" ? <Button variant="danger" disabled={decision.isPending} onClick={() => decision.mutate({ userId: selectedAdmission.userId, decision: "rejected", note: "Please contact the office if you want to reapply." })}>Reject</Button> : null}
            <Button disabled={decision.isPending} onClick={() => {
              if (selectedAdmission.admissionStatus === "rejected" && !window.confirm("Approve this previously rejected application?")) return;
              decision.mutate({ userId: selectedAdmission.userId, decision: "approved", note: "" });
            }}>Approve</Button>
          </> : null}
        </> : null}
      >
        {selectedAdmission ? <>
          <ErrorNote error={error} />
          <StudentDetailGrid fields={[
            ["Email", selectedAdmission.email],
            ["Phone", selectedAdmission.phone],
            ["Date of birth", selectedAdmission.dateOfBirth ? new Date(selectedAdmission.dateOfBirth).toLocaleDateString() : "Not provided"],
            ["Gender", selectedAdmission.gender],
            ["Program", selectedAdmission.program?.name],
            ["Home address", selectedAdmission.address],
            ["Guardian", selectedAdmission.guardianName],
            ["Guardian phone", selectedAdmission.guardianPhone],
            ["Guardian email", selectedAdmission.guardianEmail],
            ["Account status", selectedAdmission.status],
            ["Admission status", selectedAdmission.admissionStatus],
            ["Review note", selectedAdmission.reviewNote],
          ]} />
          {selectedAdmission.status === "pending_email" ? <p className="mt-4 rounded-2xl border border-gold/30 bg-gold/10 px-4 py-3 text-sm leading-6 text-pitch">This application is waiting for email verification. Approval becomes available once the applicant confirms their email.</p> : null}
          <div className="mt-5"><StudentContactActions student={selectedAdmission} /></div>
        </> : null}
      </StudentDetailPortal>
      {!matchingApplications && !admissions.isLoading && !admissions.error ? <div className="mt-6"><Empty title={search ? "No applications found" : "No applications"} body={search ? "Try a different name, email or registration ID." : "New registrations show up here after a player submits the public form."} /></div> : null}
    </section>
  );
}
