import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  aggregate: vi.fn(),
  deleteMany: vi.fn(),
  findBatch: vi.fn(),
  countStudents: vi.fn(),
  cacheDel: vi.fn(),
  recordAudit: vi.fn(),
}));

vi.mock("../src/models/index.js", () => ({
  Attendance: { aggregate: mocks.aggregate, deleteMany: mocks.deleteMany },
  Batch: { findOne: mocks.findBatch },
  StudentProfile: { countDocuments: mocks.countStudents },
  User: {},
}));
vi.mock("../src/config/redis.js", () => ({ cacheDel: mocks.cacheDel }));
vi.mock("../src/utils/audit.js", () => ({ recordAudit: mocks.recordAudit }));

const { attendanceDailySummary, deleteBatchAttendance } = await import("../src/modules/attendance/attendance.service.js");

const batch = { _id: "batch-db-id", id: "batch-id", coachIds: [] };
const admin = { id: "admin-id", role: "admin" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findBatch.mockResolvedValue(batch);
  mocks.countStudents.mockResolvedValue(3);
  mocks.aggregate.mockResolvedValue([
    { _id: { date: "2026-11-28", status: "present" }, count: 2 },
    { _id: { date: "2026-11-28", status: "absent" }, count: 1 },
    { _id: { date: "2026-11-30", status: "leave" }, count: 1 },
  ]);
  mocks.deleteMany.mockResolvedValue({ deletedCount: 7 });
});

it("returns a bounded daily series including days without attendance", async () => {
  const result = await attendanceDailySummary(admin, {
    batchId: "batch-id",
    from: "2026-11-28",
    to: "2026-11-30",
  });

  expect(result).toEqual({
    batchId: "batch-id",
    from: "2026-11-28",
    to: "2026-11-30",
    totalStudents: 3,
    days: [
      { date: "2026-11-28", present: 2, absent: 1, leave: 0 },
      { date: "2026-11-29", present: 0, absent: 0, leave: 0 },
      { date: "2026-11-30", present: 0, absent: 0, leave: 1 },
    ],
  });
  expect(mocks.aggregate).toHaveBeenCalledWith(expect.arrayContaining([
    { $match: { batchId: batch._id, date: { $gte: "2026-11-28", $lte: "2026-11-30" } } },
  ]));
});

it("rejects daily summary ranges outside the supported window", async () => {
  await expect(attendanceDailySummary(admin, {
    batchId: "batch-id",
    from: "2026-01-01",
    to: "2026-04-02",
  })).rejects.toMatchObject({ status: 400, code: "DATE_RANGE" });
  expect(mocks.aggregate).not.toHaveBeenCalled();
});

it("deletes only the selected batch attendance and records an audit event", async () => {
  await expect(deleteBatchAttendance(admin, "batch-id")).resolves.toEqual({ ok: true, deletedCount: 7 });

  expect(mocks.deleteMany).toHaveBeenCalledWith({ batchId: batch._id });
  expect(mocks.recordAudit).toHaveBeenCalledWith("admin-id", "attendance.batch.delete", "batch-id", { deletedCount: 7 });
});

it("does not allow coaches to delete batch attendance", async () => {
  await expect(deleteBatchAttendance({ id: "coach-id", role: "coach" }, "batch-id"))
    .rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
  expect(mocks.deleteMany).not.toHaveBeenCalled();
});
