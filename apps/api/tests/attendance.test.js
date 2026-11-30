import { beforeEach, expect, it, vi } from "vitest";
import { attendanceHistoryQuerySchema } from "@neerapace/shared";

const mocks = vi.hoisted(() => ({
  aggregate: vi.fn(),
  deleteMany: vi.fn(),
  findAttendance: vi.fn(),
  findBatch: vi.fn(),
  countStudents: vi.fn(),
  cacheDel: vi.fn(),
  recordAudit: vi.fn(),
}));

vi.mock("../src/models/index.js", () => ({
  Attendance: { aggregate: mocks.aggregate, deleteMany: mocks.deleteMany, find: mocks.findAttendance },
  Batch: { findOne: mocks.findBatch },
  StudentProfile: { countDocuments: mocks.countStudents },
  User: {},
}));
vi.mock("../src/config/redis.js", () => ({ cacheDel: mocks.cacheDel }));
vi.mock("../src/utils/audit.js", () => ({ recordAudit: mocks.recordAudit }));

const {
  attendanceDailySummary,
  deleteBatchAttendance,
  listStudentAttendanceHistory,
} = await import("../src/modules/attendance/attendance.service.js");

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

it("returns student attendance history newest-first with a stable next cursor", async () => {
  const rows = [
    { _id: "000000000000000000000003", date: "2026-11-30", status: "present" },
    { _id: "000000000000000000000002", date: "2026-11-29", status: "absent" },
    { _id: "000000000000000000000001", date: "2026-11-29", status: "leave" },
  ];
  const query = {
    select: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(rows),
  };
  mocks.findAttendance.mockReturnValue(query);

  const result = await listStudentAttendanceHistory({ id: "student-id", role: "student" }, { limit: 2 });

  expect(mocks.findAttendance).toHaveBeenCalledWith({ studentId: "student-id" });
  expect(query.sort).toHaveBeenCalledWith({ date: -1, _id: -1 });
  expect(query.limit).toHaveBeenCalledWith(3);
  expect(result).toEqual({
    data: [
      { id: rows[0]._id, date: "2026-11-30", status: "present" },
      { id: rows[1]._id, date: "2026-11-29", status: "absent" },
    ],
    meta: { nextCursor: { date: "2026-11-29", id: rows[1]._id } },
  });
});

it("restricts attendance history to the signed-in student", async () => {
  await expect(listStudentAttendanceHistory({ id: "coach-id", role: "coach" }, { limit: 50 }))
    .rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
  expect(mocks.findAttendance).not.toHaveBeenCalled();
});

it("requires a complete cursor and caps history page size", () => {
  expect(attendanceHistoryQuerySchema.safeParse({ beforeDate: "2026-11-30", limit: 50 }).success).toBe(false);
  expect(attendanceHistoryQuerySchema.safeParse({ limit: 101 }).success).toBe(false);
  expect(attendanceHistoryQuerySchema.safeParse({ beforeDate: "2026-11-30", beforeId: "000000000000000000000001" }).success).toBe(true);
});
