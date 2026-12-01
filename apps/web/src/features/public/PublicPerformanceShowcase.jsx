import { useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { api } from "../../lib/api.js";

function formatSpeed(value) {
  return typeof value === "number" ? value.toFixed(1) : "—";
}

function formatDate(value) {
  if (!value) return "No session date available";
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

export function PublicPerformanceShowcase() {
  const carouselRef = useRef(null);
  const performance = useQuery({
    queryKey: ["public-performance"],
    queryFn: () => api.get("/performance/public"),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });
  const players = performance.data || [];
  const move = (direction) => {
    const carousel = carouselRef.current;
    if (!carousel) return;
    carousel.scrollBy({ left: direction * carousel.clientWidth, behavior: "smooth" });
  };

  return (
    <div className="mt-7 rounded-2xl border border-[#1F2937] bg-[#111827] p-5 shadow-lg sm:p-6">
      {performance.isLoading ? <p className="py-12 text-center text-sm text-[#94A3B8]">Loading shared player records…</p> : null}
      {performance.isError ? <p role="status" className="py-12 text-center text-sm text-rose-300">Shared player records are temporarily unavailable.</p> : null}
      {!performance.isLoading && !performance.isError && !players.length ? (
        <p className="py-12 text-center text-sm text-[#94A3B8]">Player performance will appear here when the academy shares a record.</p>
      ) : null}

      {players.length ? (
        <div ref={carouselRef} className="-mx-1 flex snap-x snap-mandatory overflow-x-auto scroll-smooth px-1 [scrollbar-width:thin] [-webkit-overflow-scrolling:touch]" aria-label="Shared student performance">
          {players.map((player) => {
            const points = (player.trendPoints || []).filter((point) => typeof point.speed === "number");
            const minSpeed = Math.min(...points.map((point) => point.speed));
            const maxSpeed = Math.max(...points.map((point) => point.speed));
            const speedRange = Math.max(1, maxSpeed - minSpeed);
            const initials = String(player.name || "").split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();
            return (
              <article key={player.id} className="w-full shrink-0 snap-center pr-1" aria-label={`${player.name} performance`}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2937] pb-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#059669]/50 bg-[#059669]/20 text-sm font-bold text-[#10B981]">{initials}</div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#F8FAFC]">{player.name}</p>
                      <p className="mt-0.5 truncate text-xs text-[#94A3B8]">{player.batch || "Academy player"} · Coach: {(player.coaches || []).join(", ") || "Not assigned"}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {players.length > 1 ? (
                      <div className="hidden items-center gap-2 md:flex">
                        <button type="button" aria-label="Previous player" onClick={() => move(-1)} className="grid h-8 w-8 place-items-center rounded-full border border-[#334155] text-[#CBD5E1] transition hover:border-[#10B981] hover:text-[#10B981]">←</button>
                        <button type="button" aria-label="Next player" onClick={() => move(1)} className="grid h-8 w-8 place-items-center rounded-full border border-[#334155] text-[#CBD5E1] transition hover:border-[#10B981] hover:text-[#10B981]">→</button>
                      </div>
                    ) : null}
                    <span className="rounded-md border border-[#1F2937] bg-[#0B1120] px-2.5 py-1 text-xs font-medium text-[#F59E0B]">Live Portal View</span>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-12">
                  <div className="rounded-xl border border-[#1F2937] bg-[#0B1120] p-4 sm:col-span-7">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-[#CBD5E1]">Bowling Pace Progression</p>
                        <p className="mt-0.5 text-[11px] text-[#94A3B8]">Recent recorded sessions · km/h</p>
                      </div>
                      <span className="text-xs font-semibold text-[#10B981]">{points.length} speed records</span>
                    </div>
                    {points.length ? (
                      <div className="mt-5 grid h-32 grid-cols-5 items-end gap-2.5 pt-4">
                        {points.map((point, index) => {
                          const isLatest = index === points.length - 1;
                          const heightPct = 45 + ((point.speed - minSpeed) / speedRange) * 50;
                          return (
                            <div key={`${point.sessionDate}-${index}`} className="flex h-full flex-col items-center justify-end">
                              <span className={`mb-1.5 text-[11px] font-semibold ${isLatest ? "text-[#10B981]" : "text-[#94A3B8]"}`}>{formatSpeed(point.speed)}</span>
                              <div
                                style={{ height: `${heightPct}%` }}
                                className={`w-full max-w-[34px] rounded-t-md transition-all ${isLatest ? "border border-[#10B981] bg-[#059669]" : "bg-[#1F2937]"}`}
                              />
                              <span className="mt-1.5 text-[11px] text-[#94A3B8]">{formatDate(point.sessionDate).split(" ")[0]}</span>
                            </div>
                          );
                        })}
                      </div>
                    ) : <p className="mt-8 text-center text-xs text-[#94A3B8]">No speed readings in the shared sessions yet.</p>}
                  </div>

                  <div className="flex flex-col justify-between gap-4 sm:col-span-5">
                    <div className="rounded-xl border border-[#1F2937] bg-[#0B1120] p-4">
                      <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                        <span>Peak Delivery</span>
                        <span aria-hidden="true" className="text-[#10B981]">★</span>
                      </div>
                      <p className="mt-2 text-2xl font-bold text-[#F8FAFC]">{formatSpeed(player.peakSpeed)} km/h</p>
                      <p className="mt-1 text-xs text-[#94A3B8]">Highest recorded bowling speed</p>
                    </div>
                    <div className="rounded-xl border border-[#1F2937] bg-[#0B1120] p-4">
                      <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                        <span>Average Speed</span>
                        <span aria-hidden="true" className="text-[#F59E0B]">↗</span>
                      </div>
                      <p className="mt-2 text-2xl font-bold text-[#F8FAFC]">{formatSpeed(player.overallAvgSpeed)} km/h</p>
                      <p className="mt-1 text-xs text-[#10B981]">{player.totalSessions} shared sessions</p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 rounded-xl border border-[#1F2937] bg-[#0B1120] p-4">
                  <p className="text-xs font-semibold text-[#F59E0B]">Assigned Academy Coach</p>
                  <p className="mt-2 text-sm text-[#CBD5E1]">{(player.coaches || []).join(", ") || "Coach not assigned"}</p>
                  <p className="mt-2 text-[11px] text-[#94A3B8]">Latest shared session · {formatDate(player.lastSessionDate)}</p>
                </div>
              </article>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function PublicPerformanceSection() {
  return (
    <section className="border-y border-[#1F2937] bg-[#0B1120] py-12 text-slate-100 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#10B981]">Digital Player Tracking</p>
        <h2 className="mt-2 text-2xl font-bold text-[#F8FAFC] sm:text-3xl">Measurable Growth on the Student Portal</h2>
        <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#94A3B8] sm:text-base">
          Explore performance records that academy administrators have chosen to share publicly.
        </p>
        <PublicPerformanceShowcase />
      </div>
    </section>
  );
}
