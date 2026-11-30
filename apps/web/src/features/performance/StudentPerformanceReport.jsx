import { Badge, Empty } from "../../components/ui.jsx";

function formatSessionDate(value) {
  if (!value) return "Date not recorded";
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

function speed(value) {
  return typeof value === "number" ? value.toFixed(1) : "—";
}

function SpeedChart({ points = [] }) {
  const readings = points.filter((point) => typeof point.speed === "number");
  if (!readings.length) {
    return <div className="grid h-52 place-items-center rounded-2xl bg-white text-sm text-ink/55">Speed readings will appear here after a session is logged.</div>;
  }
  const width = 620;
  const height = 220;
  const left = 38;
  const right = 18;
  const top = 18;
  const bottom = 42;
  const speeds = readings.map((point) => point.speed);
  const min = Math.floor(Math.min(...speeds) / 5) * 5 - 5;
  const max = Math.ceil(Math.max(...speeds) / 5) * 5 + 5;
  const x = (index) => (readings.length === 1 ? width / 2 : left + (index * (width - left - right)) / (readings.length - 1));
  const y = (value) => top + ((max - value) * (height - top - bottom)) / Math.max(1, max - min);
  const coordinates = readings.map((point, index) => `${x(index)},${y(point.speed)}`).join(" ");
  const labelIndexes = new Set([0, Math.floor((readings.length - 1) / 2), readings.length - 1]);
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white p-2 sm:p-4">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label="Recent bowling speed progression chart">
        <line x1={left} y1={height - bottom} x2={width - right} y2={height - bottom} stroke="currentColor" className="text-line" />
        <polyline points={coordinates} fill="none" stroke="#24634f" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {readings.map((point, index) => (
          <g key={`${point.sessionDate}-${index}`}>
            <circle cx={x(index)} cy={y(point.speed)} r="5" fill="#d4b36e" stroke="#173b32" strokeWidth="2" />
            {labelIndexes.has(index) ? (
              <text x={x(index)} y={height - 15} textAnchor="middle" fontSize="11" fill="#585b54">
                {new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(point.sessionDate))}
              </text>
            ) : null}
          </g>
        ))}
        <text x="4" y={top + 4} fontSize="11" fill="#585b54">{max}</text>
        <text x="4" y={height - bottom} fontSize="11" fill="#585b54">{min}</text>
      </svg>
    </div>
  );
}

export function StudentPerformanceReport({ report, onEdit, onDelete }) {
  const records = report?.records || [];
  const delta = report?.speedDelta;
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <article className="rounded-2xl border border-line bg-paper p-4">
          <p className="text-xs uppercase tracking-wide text-ink/55">Peak speed</p>
          <p className="mt-1 font-serif text-3xl text-pitch">{speed(report?.peakSpeed)} <span className="text-sm">km/h</span></p>
        </article>
        <article className="rounded-2xl border border-line bg-paper p-4">
          <p className="text-xs uppercase tracking-wide text-ink/55">Average speed</p>
          <p className="mt-1 font-serif text-3xl text-pitch">{speed(report?.overallAvgSpeed)} <span className="text-sm">km/h</span></p>
          <span className={`mt-1 inline-flex rounded-full px-2 py-1 text-xs ${delta > 0 ? "bg-fairway/10 text-fairway" : delta < 0 ? "bg-clay/10 text-clay" : "bg-gold/20 text-pitch"}`}>
            {delta == null ? "No speed change yet" : `${delta > 0 ? "+" : ""}${delta.toFixed(1)} km/h`}
          </span>
        </article>
        <article className="rounded-2xl border border-line bg-paper p-4">
          <p className="text-xs uppercase tracking-wide text-ink/55">Sessions logged</p>
          <p className="mt-1 font-serif text-3xl text-pitch">{report?.totalSessions ?? 0}</p>
          <p className="mt-1 text-xs text-ink/60">Average rating: {report?.avgRating == null ? "—" : `${report.avgRating.toFixed(1)}/10`}</p>
        </article>
      </div>

      <section>
        <div className="mb-3">
          <h3 className="font-serif text-xl text-pitch">Speed progression</h3>
          <p className="text-xs text-ink/60">Recent recorded top speeds, oldest to newest (km/h).</p>
        </div>
        <SpeedChart points={report?.trendPoints} />
      </section>

      <section>
        <h3 className="mb-3 font-serif text-xl text-pitch">Session logbook</h3>
        {!records.length ? <Empty title="No sessions logged yet" body="Your coach will add training results here. Keep showing up and your progress will soon take shape." /> : (
          <div className="space-y-3">
            {records.map((record) => (
              <article key={record.id} className="rounded-2xl border border-line bg-paper p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-pitch">{formatSessionDate(record.sessionDate)}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-pitch px-3 py-1 text-sm font-semibold text-cream">
                        {record.topBowlingSpeed == null ? "—" : `${speed(record.topBowlingSpeed)} km/h`}
                      </span>
                      <Badge tone="gold">{record.deliveryType}</Badge>
                      <Badge>{record.category}</Badge>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-pitch">{record.performanceRating}/10</span>
                    {onEdit ? <button type="button" className="rounded-lg px-2 py-1 text-sm text-fairway hover:bg-fairway/10" onClick={() => onEdit(record)}>Edit</button> : null}
                    {onDelete ? <button type="button" className="rounded-lg px-2 py-1 text-sm text-clay hover:bg-clay/10" onClick={() => onDelete(record)}>Delete</button> : null}
                  </div>
                </div>
                {record.avgBowlingSpeed != null ? <p className="mt-2 text-sm text-ink/70">Spell average: {speed(record.avgBowlingSpeed)} km/h</p> : null}
                {record.fitnessScore != null ? <p className="mt-1 text-sm text-ink/70">Fitness score: {record.fitnessScore}/10</p> : null}
                {record.coachRemarks ? <p className="mt-3 border-t border-line pt-3 text-sm leading-relaxed text-ink/75">{record.coachRemarks}</p> : null}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
