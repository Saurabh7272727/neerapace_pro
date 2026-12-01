import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Badge, Button, Empty, ErrorNote, Field, PageTitle, inputClass } from "../../components/ui.jsx";
import { useSession } from "../../hooks/useSession.js";
import { api } from "../../lib/api.js";
import { StudentPerformanceReport } from "./StudentPerformanceReport.jsx";

const batches = ["U-14", "U-16", "U-19", "Senior"];
const categories = ["Bowling", "Batting", "Fielding", "Fitness", "All-Round"];
const deliveries = ["Outswinger", "Inswinger", "Yorker", "Bouncer", "Slow Ball", "Off-Spin", "Leg-Spin", "Stock Ball", "N/A"];

function today() {
  return new Date().toISOString().slice(0, 10);
}

function initialForm() {
  return {
    sessionDate: today(),
    category: "Bowling",
    topBowlingSpeed: "",
    avgBowlingSpeed: "",
    deliveryType: "Stock Ball",
    performanceRating: 7,
    fitnessScore: "",
    coachRemarks: "",
  };
}

function speedLabel(value) {
  return value == null ? "—" : `${Number(value).toFixed(1)} km/h`;
}

function formatSessionDate(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function AdminPerformancePage() {
  const queryClient = useQueryClient();
  const session = useSession();
  const [mode, setMode] = useState("log");
  const [batch, setBatch] = useState("");
  const [search, setSearch] = useState("");
  const [studentId, setStudentId] = useState("");
  const [selectedStudentInfo, setSelectedStudentInfo] = useState(null);
  const [studentListOpen, setStudentListOpen] = useState(false);
  const [selectedReportId, setSelectedReportId] = useState("");
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState(initialForm);
  const [feedback, setFeedback] = useState("");
  const studentListRef = useRef(null);
  const directoryListRef = useRef(null);
  const params = new URLSearchParams();
  if (batch) params.set("batch", batch);
  if (search.trim()) params.set("search", search.trim());
  const directory = useQuery({
    queryKey: ["performance", "directory", batch, search],
    queryFn: () => api.get(`/performance/directory${params.size ? `?${params}` : ""}`),
  });
  const report = useQuery({
    queryKey: ["performance", "student", selectedReportId],
    queryFn: () => api.get(`/performance/student/${selectedReportId}`),
    enabled: Boolean(selectedReportId),
  });

  const save = useMutation({
    mutationFn: (payload) => editingId
      ? api.patch(`/performance/${editingId}`, payload)
      : api.post("/performance", payload),
    onMutate: () => setFeedback(editingId ? "Updating session…" : "Saving session…"),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["performance"] });
      setEditingId("");
      setForm(initialForm());
      setFeedback("Session saved.");
    },
    onError: (error) => setFeedback(error.message || "Could not save this session."),
  });
  const remove = useMutation({
    mutationFn: (recordId) => api.del(`/performance/${recordId}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["performance"] });
      setFeedback("Session deleted.");
    },
    onError: (error) => setFeedback(error.message || "Could not delete this session."),
  });
  const setPublic = useMutation({
    mutationFn: ({ student, isPublic }) => api.patch(`/performance/student/${student}/public`, { isPublic }),
    onSuccess: async (_result, { isPublic }) => {
      await queryClient.invalidateQueries({ queryKey: ["performance"] });
      await queryClient.invalidateQueries({ queryKey: ["public-performance"] });
      setFeedback(isPublic ? "Student performance is now public." : "Student performance is no longer public.");
    },
    onError: (error) => setFeedback(error.message || "Could not update public sharing."),
  });

  const students = directory.data || [];
  const selectedStudent = students.find((student) => student.id === studentId)
    || (selectedStudentInfo?.id === studentId ? selectedStudentInfo : null);
  const studentVirtualizer = useVirtualizer({
    count: students.length,
    getScrollElement: () => studentListRef.current,
    estimateSize: () => 70,
    overscan: 5,
    getItemKey: (index) => students[index]?.id || index,
  });
  const directoryVirtualizer = useVirtualizer({
    count: students.length,
    getScrollElement: () => directoryListRef.current,
    estimateSize: () => 72,
    overscan: 8,
    getItemKey: (index) => students[index]?.id || index,
  });
  useEffect(() => {
    if (studentListRef.current) studentListRef.current.scrollTop = 0;
    if (directoryListRef.current) directoryListRef.current.scrollTop = 0;
  }, [batch, mode, search]);
  useEffect(() => {
    if (!selectedReportId) return undefined;
    const previousOverflow = document.body.style.overflow;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setSelectedReportId("");
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [selectedReportId]);
  const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  function startEditing(record) {
    setSelectedReportId("");
    setEditingId(record.id);
    setStudentId(record.studentId);
    setSelectedStudentInfo(students.find((student) => student.id === record.studentId) || {
      id: record.studentId,
      name: report.data?.student?.name || "",
      registrationId: "",
      peakSpeed: null,
    });
    setForm({
      sessionDate: record.sessionDate ? new Date(record.sessionDate).toISOString().slice(0, 10) : today(),
      category: record.category || "Bowling",
      topBowlingSpeed: record.topBowlingSpeed ?? "",
      avgBowlingSpeed: record.avgBowlingSpeed ?? "",
      deliveryType: record.deliveryType || "Stock Ball",
      performanceRating: record.performanceRating || 7,
      fitnessScore: record.fitnessScore ?? "",
      coachRemarks: record.coachRemarks || "",
    });
    setMode("log");
    setFeedback("Editing the selected session.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function submit(event) {
    event.preventDefault();
    setFeedback("");
    const numberOrUndefined = (value) => value === "" ? undefined : Number(value);
    const payload = {
      ...form,
      topBowlingSpeed: numberOrUndefined(form.topBowlingSpeed),
      avgBowlingSpeed: numberOrUndefined(form.avgBowlingSpeed),
      fitnessScore: numberOrUndefined(form.fitnessScore),
    };
    if (!editingId) payload.studentId = studentId;
    save.mutate(payload);
  }

  return (
    <section>
      <PageTitle title="Performance & Speed" />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl text-pitch">Speed Bow tracker</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink/70">Log session results and follow each player’s bowling speed and training progress.</p>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 rounded-2xl border border-line bg-paper p-1 sm:inline-grid">
        {[["log", "+ Log session"], ["directory", "Player reports & directory"]].map(([value, label]) => (
          <button key={value} type="button" onClick={() => setMode(value)} aria-pressed={mode === value} className={`min-h-11 rounded-xl px-4 text-sm font-medium ${mode === value ? "bg-pitch text-cream" : "text-pitch hover:bg-white"}`}>
            {label}
          </button>
        ))}
      </div>

      {mode === "log" ? (
        <form onSubmit={submit} className="mt-5 space-y-5 rounded-3xl border border-line bg-paper p-4 sm:p-6">
          <div>
            <h2 className="font-serif text-2xl text-pitch">{editingId ? "Edit session" : "Quick session logger"}</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => { setBatch(""); setStudentId(""); setSelectedStudentInfo(null); }} className={`rounded-full border px-3 py-2 text-sm ${!batch ? "border-pitch bg-pitch text-cream" : "border-line text-pitch"}`}>All batches</button>
              {batches.map((value) => <button key={value} type="button" onClick={() => { setBatch(value); setStudentId(""); setSelectedStudentInfo(null); }} className={`rounded-full border px-3 py-2 text-sm ${batch === value ? "border-pitch bg-pitch text-cream" : "border-line text-pitch"}`}>{value}</button>)}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Find a player">
              <input className={inputClass} value={search} onChange={(event) => { setSearch(event.target.value); setStudentListOpen(true); }} placeholder="Name, email or registration ID" />
            </Field>
            <div className="relative text-sm">
              <span className="mb-1 block font-medium text-pitch">Student</span>
              <button
                type="button"
                className={`${inputClass} flex min-h-11 items-center justify-between gap-3 text-left`}
                aria-haspopup="listbox"
                aria-expanded={studentListOpen}
                disabled={Boolean(editingId)}
                onClick={() => setStudentListOpen((open) => !open)}
              >
                <span className="min-w-0">
                  {selectedStudent
                    ? <><span className="block truncate">{selectedStudent.name}</span><span className="block truncate text-xs text-ink/55">{selectedStudent.registrationId || "Registration ID unavailable"}</span></>
                    : "Choose a registered student"}
                </span>
                <span aria-hidden="true">{studentListOpen ? "−" : "+"}</span>
              </button>
              {studentListOpen && !editingId ? (
                <div ref={studentListRef} role="listbox" aria-label="Registered students" className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-line bg-white shadow-lg">
                  {directory.isLoading ? <p className="p-3 text-xs text-ink/55">Loading students…</p> : null}
                  {directory.isError ? <p className="p-3 text-xs text-clay">Could not load students.</p> : null}
                  {!directory.isLoading && !directory.isError && !students.length ? <p className="p-3 text-xs text-ink/55">No registered students match this search.</p> : null}
                  {students.length ? (
                    <div className="relative" style={{ height: `${studentVirtualizer.getTotalSize()}px` }}>
                      {studentVirtualizer.getVirtualItems().map((virtualRow) => {
                        const student = students[virtualRow.index];
                        return (
                          <button
                            key={virtualRow.key}
                            type="button"
                            role="option"
                            aria-selected={student.id === studentId}
                            className={`absolute left-0 top-0 flex h-[70px] w-full items-center justify-between gap-3 border-b border-line/70 px-3 text-left hover:bg-paper ${student.id === studentId ? "bg-paper" : "bg-white"}`}
                            style={{ transform: `translateY(${virtualRow.start}px)` }}
                            onClick={() => {
                              setStudentId(student.id);
                              setSelectedStudentInfo(student);
                              setStudentListOpen(false);
                            }}
                          >
                            <span className="min-w-0">
                              <span className="block truncate font-medium text-pitch">{student.name}</span>
                              <span className="block truncate text-xs text-ink/55">{student.registrationId || "Registration ID unavailable"}</span>
                            </span>
                            <span className="shrink-0 text-xs text-ink/65">Peak {speedLabel(student.peakSpeed)}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
          {directory.isError ? <ErrorNote error={directory.error} /> : null}
          {selectedStudent ? <p className="text-sm text-ink/65">Registration ID: <strong className="text-pitch">{selectedStudent.registrationId || "—"}</strong> · Peak: <strong className="text-pitch">{speedLabel(selectedStudent.peakSpeed)}</strong></p> : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Session date">
              <input className={inputClass} type="date" value={form.sessionDate} onChange={(event) => setField("sessionDate", event.target.value)} required />
            </Field>
            <Field label="Training category">
              <select className={inputClass} value={form.category} onChange={(event) => setField("category", event.target.value)}>
                {categories.map((category) => <option key={category}>{category}</option>)}
              </select>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Top bowling speed (km/h)">
              <div className="flex gap-2">
                <button className="min-h-11 min-w-12 rounded-xl border border-line bg-white text-lg text-pitch" type="button" aria-label="Decrease top speed by 0.5" onClick={() => setField("topBowlingSpeed", String(Math.max(40, Number(form.topBowlingSpeed || 40) - 0.5)))}>-0.5</button>
                <input className={inputClass} type="number" step="0.1" min="40" max="175" value={form.topBowlingSpeed} onChange={(event) => setField("topBowlingSpeed", event.target.value)} placeholder="e.g. 136.4" />
                <button className="min-h-11 min-w-12 rounded-xl border border-line bg-white text-lg text-pitch" type="button" aria-label="Increase top speed by 0.5" onClick={() => setField("topBowlingSpeed", String(Math.min(175, Number(form.topBowlingSpeed || 40) + 0.5)))}>+0.5</button>
              </div>
            </Field>
            <Field label="Spell average speed (km/h)">
              <input className={inputClass} type="number" step="0.1" min="40" max="175" value={form.avgBowlingSpeed} onChange={(event) => setField("avgBowlingSpeed", event.target.value)} placeholder="Optional" />
            </Field>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-pitch">Delivery type</legend>
            <div className="flex flex-wrap gap-2">
              {deliveries.map((delivery) => <button key={delivery} type="button" aria-pressed={form.deliveryType === delivery} onClick={() => setField("deliveryType", delivery)} className={`rounded-full border px-3 py-2 text-sm ${form.deliveryType === delivery ? "border-gold bg-gold/25 text-pitch" : "border-line bg-white text-ink/75"}`}>{delivery}</button>)}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`Session rating: ${form.performanceRating}/10`}>
              <input className="w-full accent-fairway" type="range" min="1" max="10" step="1" value={form.performanceRating} onChange={(event) => setField("performanceRating", Number(event.target.value))} />
            </Field>
            <Field label="Fitness score (optional)">
              <input className={inputClass} type="number" min="1" max="10" step="1" value={form.fitnessScore} onChange={(event) => setField("fitnessScore", event.target.value)} placeholder="1–10" />
            </Field>
          </div>
          <Field label="Coach remarks">
            <textarea className={`${inputClass} min-h-24`} maxLength="600" value={form.coachRemarks} onChange={(event) => setField("coachRemarks", event.target.value)} placeholder="Add a note about the session or next steps" />
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={save.isPending || (!editingId && !studentId)}>{save.isPending ? "Saving…" : editingId ? "Update session" : "Save session"}</Button>
            {editingId ? <Button variant="ghost" onClick={() => { setEditingId(""); setForm(initialForm()); setFeedback(""); }}>Cancel edit</Button> : null}
            {feedback ? <span role="status" className="text-sm text-fairway">{feedback}</span> : null}
          </div>
        </form>
      ) : (
        <div className="mt-5 space-y-5">
          <div className="rounded-3xl border border-line bg-paper p-4 sm:p-5">
            <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
              <Field label="Search student">
                <input className={inputClass} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name, email or registration ID" />
              </Field>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setBatch("")} className={`rounded-full border px-3 py-2 text-sm ${!batch ? "border-pitch bg-pitch text-cream" : "border-line text-pitch"}`}>All</button>
                {batches.map((value) => <button key={value} type="button" onClick={() => setBatch(value)} className={`rounded-full border px-3 py-2 text-sm ${batch === value ? "border-pitch bg-pitch text-cream" : "border-line text-pitch"}`}>{value}</button>)}
              </div>
            </div>
            {setPublic.isError ? <div className="mt-4"><ErrorNote error={setPublic.error} /></div> : null}
            {feedback && !setPublic.isError ? <p role="status" className="mt-3 text-sm text-fairway">{feedback}</p> : null}
            {directory.isError ? <div className="mt-4"><ErrorNote error={directory.error} /></div> : null}
            {directory.isLoading ? <p className="mt-4 animate-pulse text-sm text-ink/55">Loading player reports…</p> : null}
            {students.length ? (
              <div ref={directoryListRef} role="table" aria-label="Student performance directory" aria-rowcount={students.length + 1} className="mt-4 max-h-[65vh] overflow-auto rounded-2xl border border-line bg-white">
                <div className="sticky top-0 z-10 grid min-w-[1020px] grid-cols-[140px_minmax(200px,1fr)_100px_100px_100px_110px_110px_120px] bg-paper text-left text-xs uppercase tracking-wide text-ink/55" role="row">
                  {["Registration ID", "Name", "Batch", "Peak speed", "Avg speed", "Last session", "Public", "Report"].map((heading) => <span key={heading} role="columnheader" className="px-3 py-3 font-medium">{heading}</span>)}
                </div>
                <div className="relative min-w-[1020px]" style={{ height: `${directoryVirtualizer.getTotalSize()}px` }}>
                  {directoryVirtualizer.getVirtualItems().map((virtualRow) => {
                    const student = students[virtualRow.index];
                    return (
                      <div key={virtualRow.key} role="row" className="absolute left-0 top-0 grid h-[72px] w-full grid-cols-[140px_minmax(200px,1fr)_100px_100px_100px_110px_110px_120px] items-center border-t border-line/70 text-sm" style={{ transform: `translateY(${virtualRow.start}px)` }}>
                        <span role="cell" className="truncate px-3 font-mono text-xs text-ink/70">{student.registrationId || "—"}</span>
                        <span role="cell" className="min-w-0 px-3"><span className="block truncate font-semibold text-pitch">{student.name}</span><span className="block truncate text-xs text-ink/55">{student.email}</span></span>
                        <span role="cell" className="px-3"><Badge tone="gold">{student.batch || "Unassigned"}</Badge></span>
                        <span role="cell" className="px-3">{speedLabel(student.peakSpeed)}</span>
                        <span role="cell" className="px-3">{speedLabel(student.overallAvgSpeed)}</span>
                        <span role="cell" className="px-3">{formatSessionDate(student.lastSessionDate)}</span>
                        <span role="cell" className="px-2">{session.data?.role === "admin" ? <button type="button" className="text-xs font-medium text-fairway underline disabled:opacity-60" disabled={setPublic.isPending} onClick={() => setPublic.mutate({ student: student.id, isPublic: !student.performancePublic })}>{student.performancePublic ? "Stop sharing" : "Share"}</button> : <span className="text-xs text-ink/55">{student.performancePublic ? "Shared" : "Private"}</span>}</span>
                        <span role="cell" className="px-3"><button type="button" className="font-medium text-fairway underline" onClick={() => setSelectedReportId(student.id)}>View report</button></span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : !directory.isLoading && !directory.isError ? <div className="mt-4"><Empty title="No players match" body="Try another search or batch filter." /></div> : null}
          </div>

        </div>
      )}
      {selectedReportId ? createPortal(
        <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-pitch/70 px-3 py-5 backdrop-blur-sm sm:px-6 sm:pt-8" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedReportId("");
        }}>
          <section role="dialog" aria-modal="true" aria-labelledby="performance-report-title" className="my-auto max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-3xl border border-gold/40 bg-white p-4 shadow-2xl shadow-black/30 sm:p-6">
            <div className="sticky top-0 z-10 -mx-4 -mt-4 mb-5 flex items-start justify-between gap-3 border-b border-line bg-white/95 px-4 py-4 backdrop-blur sm:-mx-6 sm:-mt-6 sm:px-6">
              <div>
                <h2 id="performance-report-title" className="font-serif text-2xl text-pitch">{report.data?.student?.name || "Player report"}</h2>
                <p className="text-sm text-ink/60">Performance summary and session history</p>
              </div>
              <button type="button" autoFocus className="shrink-0 rounded-full border border-line px-3 py-2 text-sm text-pitch hover:bg-paper" onClick={() => setSelectedReportId("")}>Close report</button>
            </div>
            {report.isLoading ? <p className="animate-pulse text-sm text-ink/55">Loading player report…</p> : null}
            {report.isError ? <ErrorNote error={report.error} /> : null}
            {report.data ? <StudentPerformanceReport report={report.data} recordsEndpoint={`/performance/student/${selectedReportId}`} onEdit={startEditing} onDelete={(record) => {
              if (window.confirm("Delete this performance session?")) remove.mutate(record.id);
            }} /> : null}
            {remove.isError ? <div className="mt-3"><ErrorNote error={remove.error} /></div> : null}
            {feedback && !editingId ? <p role="status" className="mt-3 text-sm text-fairway">{feedback}</p> : null}
          </section>
        </div>,
        document.body,
      ) : null}
    </section>
  );
}
