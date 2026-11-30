import { beforeEach, expect, it, vi } from "vitest";
import { createPerformanceSchema, updatePerformanceSchema } from "@neerapace/shared";

const mocks = vi.hoisted(() => ({
  findPerformance: vi.fn(),
  createPerformance: vi.fn(),
  findPerformanceById: vi.fn(),
  updatePerformance: vi.fn(),
  deletePerformance: vi.fn(),
  aggregatePerformance: vi.fn(),
  findBatches: vi.fn(),
  findStudentProfile: vi.fn(),
  findStudentProfiles: vi.fn(),
  findUsers: vi.fn(),
  findUser: vi.fn(),
}));

vi.mock("../src/models/index.js", () => ({
  Performance: {
    find: mocks.findPerformance,
    create: mocks.createPerformance,
    findById: mocks.findPerformanceById,
    findByIdAndUpdate: mocks.updatePerformance,
    findByIdAndDelete: mocks.deletePerformance,
    aggregate: mocks.aggregatePerformance,
  },
  Batch: { find: mocks.findBatches },
  StudentProfile: { findOne: mocks.findStudentProfile, find: mocks.findStudentProfiles },
  User: { findOne: mocks.findUser, find: mocks.findUsers },
}));

const {
  createRecord,
  deleteRecord,
  getStudentPerformanceSummary,
  listDirectorySummary,
  updateRecord,
} = await import("../src/modules/performance/performance.service.js");
const studentId = "0123456789abcdef01234567";

beforeEach(() => {
  vi.clearAllMocks();
});

it("applies creation defaults while enforcing the record fields", () => {
  const parsed = createPerformanceSchema.parse({
    studentId,
    performanceRating: 8,
    coachRemarks: "  Strong spell  ",
  });
  expect(parsed.sessionDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(parsed).toMatchObject({
    studentId,
    category: "Bowling",
    deliveryType: "Stock Ball",
    coachRemarks: "Strong spell",
  });
  expect(createPerformanceSchema.safeParse({ studentId, performanceRating: 8, sessionDate: "2026-02-30" }).success).toBe(false);
  expect(createPerformanceSchema.safeParse({ studentId, performanceRating: 11 }).success).toBe(false);
  expect(createPerformanceSchema.safeParse({ studentId, performanceRating: 8, topBowlingSpeed: 39 }).success).toBe(false);
});

it("does not allow updates to mutate the student association", () => {
  const parsed = updatePerformanceSchema.parse({ studentId, performanceRating: 9 });
  expect(parsed).toEqual({ performanceRating: 9 });
  expect(updatePerformanceSchema.parse({})).toEqual({});
  expect(updatePerformanceSchema.safeParse({ topBowlingSpeed: 176 }).success).toBe(false);
});

it("uses the student's assigned batch when a record does not specify one", async () => {
  const studentQuery = { select: vi.fn().mockResolvedValue({ _id: studentId }) };
  const profileQuery = {
    select: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue({
      batchId: { _id: "batch-id", name: "U-16" },
      admissionStatus: "approved",
    }),
  };
  const batchesQuery = { select: vi.fn().mockResolvedValue([{ _id: "batch-id" }]) };
  const populated = {
    _id: "record-id",
    studentId: { _id: studentId, name: "Ravi" },
    recordedBy: { _id: "coach-id", name: "Coach" },
    sessionDate: new Date("2026-11-30"),
  };
  const populatedQuery = {
    populate: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(populated),
  };
  mocks.findUser.mockReturnValue(studentQuery);
  mocks.findStudentProfile.mockReturnValue(profileQuery);
  mocks.findBatches.mockReturnValue(batchesQuery);
  mocks.createPerformance.mockResolvedValue({ _id: "record-id" });
  mocks.findPerformanceById.mockReturnValue(populatedQuery);

  const result = await createRecord(
    { id: "coach-id", role: "coach" },
    { studentId, performanceRating: 8, coachRemarks: "  Strong spell  " },
  );

  expect(mocks.createPerformance).toHaveBeenCalledWith(expect.objectContaining({
    studentId,
    recordedBy: "coach-id",
    batch: "U-16",
    coachRemarks: "Strong spell",
  }));
  expect(result).toMatchObject({ id: "record-id", studentId, studentName: "Ravi" });
});

it("does not return a report to a coach outside the student's assigned batch", async () => {
  const batchesQuery = { select: vi.fn().mockResolvedValue([{ _id: "assigned-batch" }]) };
  const profileQuery = { select: vi.fn().mockResolvedValue(null) };
  mocks.findBatches.mockReturnValue(batchesQuery);
  mocks.findStudentProfile.mockReturnValue(profileQuery);

  await expect(getStudentPerformanceSummary(studentId, 20, { id: "coach-id", role: "coach" }))
    .rejects.toMatchObject({ status: 404, code: "STUDENT_NOT_FOUND" });
  expect(mocks.findPerformance).not.toHaveBeenCalled();
});

it("blocks coaches from editing or deleting records outside their assigned batches", async () => {
  const recordId = "2123456789abcdef01234567";
  const recordQuery = { select: vi.fn().mockResolvedValue({ studentId }) };
  const batchesQuery = { select: vi.fn().mockResolvedValue([{ _id: "assigned-batch" }]) };
  const profileQuery = { select: vi.fn().mockResolvedValue(null) };
  const coach = { id: "coach-id", role: "coach" };
  mocks.findPerformanceById.mockReturnValue(recordQuery);
  mocks.findBatches.mockReturnValue(batchesQuery);
  mocks.findStudentProfile.mockReturnValue(profileQuery);

  await expect(updateRecord(coach, recordId, { performanceRating: 9 }))
    .rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
  expect(mocks.updatePerformance).not.toHaveBeenCalled();

  mocks.findPerformanceById.mockReturnValue(recordQuery);
  mocks.findBatches.mockReturnValue(batchesQuery);
  mocks.findStudentProfile.mockReturnValue(profileQuery);
  await expect(deleteRecord(coach, recordId)).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
  expect(mocks.deletePerformance).not.toHaveBeenCalled();
});

it("limits the coach directory and its aggregates to approved assigned-batch students", async () => {
  const allowedStudentId = "1123456789abcdef01234567";
  const batchesQuery = { select: vi.fn().mockResolvedValue([{ _id: "assigned-batch" }]) };
  const profilesQuery = {
    select: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue([{
      userId: allowedStudentId,
      batchId: { name: "U-14" },
      registrationId: "NEERA-2026-0012",
    }]),
  };
  const usersQuery = {
    select: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue([{ _id: allowedStudentId, name: "Ravi", email: "ravi@example.test" }]),
  };
  mocks.findBatches.mockReturnValue(batchesQuery);
  mocks.findStudentProfiles.mockReturnValue(profilesQuery);
  mocks.findUsers.mockReturnValue(usersQuery);
  mocks.aggregatePerformance.mockResolvedValue([]);

  const result = await listDirectorySummary({}, { id: "coach-id", role: "coach" });

  expect(mocks.findStudentProfiles).toHaveBeenCalledWith({
    batchId: { $in: ["assigned-batch"] },
    admissionStatus: "approved",
  });
  expect(mocks.findUsers).toHaveBeenCalledWith({
    role: "student",
    deletedAt: null,
    _id: { $in: [allowedStudentId] },
  });
  expect(mocks.aggregatePerformance.mock.calls[0][0][0]).toEqual({
    $match: { studentId: { $in: [allowedStudentId] } },
  });
  expect(result).toHaveLength(1);
  expect(result[0].email).toBe("ravi@example.test");
  expect(result[0].registrationId).toBe("NEERA-2026-0012");
});

it("calculates speed and rating summaries over the full newest-first history", async () => {
  const records = [
    { _id: "record-4", sessionDate: new Date("2026-12-01"), topBowlingSpeed: null, avgBowlingSpeed: null, performanceRating: 10 },
    { _id: "record-3", sessionDate: new Date("2026-11-30"), topBowlingSpeed: 140, avgBowlingSpeed: 130, performanceRating: 8 },
    { _id: "record-2", sessionDate: new Date("2026-11-29"), topBowlingSpeed: 135, avgBowlingSpeed: 130, performanceRating: 7 },
    { _id: "record-1", sessionDate: new Date("2026-11-28"), topBowlingSpeed: null, avgBowlingSpeed: 120, performanceRating: 9 },
  ];
  const recordsQuery = {
    sort: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(records),
  };
  const userQuery = {
    select: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue({ _id: studentId, name: "Ravi" }),
  };
  mocks.findPerformance.mockReturnValue(recordsQuery);
  mocks.findUser.mockReturnValue(userQuery);

  const result = await getStudentPerformanceSummary(studentId);

  expect(mocks.findPerformance).toHaveBeenCalledWith({ studentId });
  expect(recordsQuery.sort).toHaveBeenCalledWith({ sessionDate: -1, _id: -1 });
  expect(result).toMatchObject({
    peakSpeed: 140,
    overallAvgSpeed: 126.7,
    latestSpeed: 140,
    speedDelta: 5,
    avgRating: 8.5,
    totalSessions: 4,
    trendPoints: [
      { sessionDate: records[3].sessionDate, speed: 120 },
      { sessionDate: records[2].sessionDate, speed: 135 },
      { sessionDate: records[1].sessionDate, speed: 140 },
      { sessionDate: records[0].sessionDate, speed: null },
    ],
  });
  expect(result.records).toHaveLength(4);
});
