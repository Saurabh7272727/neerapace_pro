import { todayUtc } from "@neerapace/shared";
import { cacheDel } from "../../config/redis.js";
import { cacheKeys } from "../../config/cacheKeys.js";
import { Attendance, Batch, StudentProfile, User } from "../../models/index.js";
import { recordAudit } from "../../utils/audit.js";
import { ApiError } from "../../utils/ApiError.js";
import { canViewBatchAttendance } from "../chat/permissions.js";

async function assertBatchVisible(actor, batchId) {
  const batch = await Batch.findOne({ _id: batchId, deletedAt: null });
  if (!batch) throw new ApiError(404, "NOT_FOUND", "Batch not found");
  if (actor.role === "admin") return batch;
  if (actor.role === "coach" && batch.coachIds.some((id) => String(id) === String(actor.id))) return batch;
  if (actor.role === "student") {
    const profile = await StudentProfile.findOne({ userId: actor.id, batchId: batch.id });
    if (profile) return batch;
  }
  throw new ApiError(403, "FORBIDDEN", "You do not have access to this batch");
}

export async function markAttendance(actor, input) {
  const batch = await assertBatchVisible(actor, input.batchId);
  if (actor.role !== "admin") throw new ApiError(403, "FORBIDDEN", "Only an admin can mark attendance");
  const profiles = await StudentProfile.find({ batchId: batch.id, userId: { $in: input.records.map((row) => row.studentId) } }).select("userId");
  const allowed = new Set(profiles.map((profile) => String(profile.userId)));
  if (allowed.size !== new Set(input.records.map((row) => row.studentId)).size) {
    throw new ApiError(400, "STUDENTS", "Every attendance row must belong to a student in this batch");
  }
  await Attendance.bulkWrite(
    input.records.map((row) => ({
      updateOne: {
        filter: { batchId: batch.id, studentId: row.studentId, date: input.date },
        update: { $set: { status: row.status, markedBy: actor.id } },
        upsert: true,
      },
    })),
  );
  await cacheDel(cacheKeys.stats);
  await recordAudit(actor.id, "attendance.mark", String(batch.id), { date: input.date, count: input.records.length });
  return listAttendance(actor, { batchId: String(batch.id), date: input.date });
}

export async function listAttendance(actor, query) {
  const filter = {};
  if (actor.role === "student") {
    filter.studentId = actor.id;
  } else if (query.batchId) {
    await assertBatchVisible(actor, query.batchId);
    filter.batchId = query.batchId;
  } else if (actor.role === "coach") {
    const batches = await Batch.find({ coachIds: actor.id, deletedAt: null }).select("_id");
    filter.batchId = { $in: batches.map((batch) => batch.id) };
  }
  if (query.studentId && actor.role !== "student") filter.studentId = query.studentId;
  if (query.date) filter.date = query.date;
  if (query.from || query.to) {
    filter.date = {};
    if (query.from) filter.date.$gte = query.from;
    if (query.to) filter.date.$lte = query.to;
  }
  const rows = await Attendance.find(filter).sort({ date: -1 }).limit(500).lean();
  const studentIds = [...new Set(rows.map((row) => String(row.studentId)))];
  const students = await User.find({ _id: { $in: studentIds } }).select("name email").lean();
  const names = new Map(students.map((student) => [String(student._id), student.name]));
  const emails = new Map(students.map((student) => [String(student._id), student.email]));
  return rows.map((row) => ({
    id: String(row._id),
    batchId: String(row.batchId),
    studentId: String(row.studentId),
    studentName: names.get(String(row.studentId)) || "",
    studentEmail: emails.get(String(row.studentId)) || "",
    date: row.date,
    status: row.status,
  }));
}

export async function listStudentAttendanceHistory(actor, query) {
  if (actor.role !== "student") throw new ApiError(403, "FORBIDDEN", "Student attendance history is private");
  const filter = { studentId: actor.id };
  if (query.beforeDate && query.beforeId) {
    filter.$or = [
      { date: { $lt: query.beforeDate } },
      { date: query.beforeDate, _id: { $lt: query.beforeId } },
    ];
  }
  const limit = query.limit || 50;
  const rows = await Attendance.find(filter)
    .select("date status")
    .sort({ date: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  const lastRow = page[page.length - 1];
  return {
    data: page.map((row) => ({ id: String(row._id), date: row.date, status: row.status })),
    meta: {
      nextCursor: hasMore && lastRow ? { date: lastRow.date, id: String(lastRow._id) } : null,
    },
  };
}

export async function attendanceDailySummary(actor, query) {
  if (!canViewBatchAttendance(actor.role)) throw new ApiError(403, "FORBIDDEN", "You cannot view this report");
  if (!query.batchId) throw new ApiError(400, "BATCH", "Choose a batch");
  const batch = await assertBatchVisible(actor, query.batchId);
  const to = query.to || todayUtc();
  const from = query.from || new Date(new Date(`${to}T00:00:00.000Z`).getTime() - 29 * 86400000).toISOString().slice(0, 10);
  const fromTime = Date.parse(`${from}T00:00:00.000Z`);
  const toTime = Date.parse(`${to}T00:00:00.000Z`);
  const isValidDate = (value, timestamp) => Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
  const rangeDays = Math.floor((toTime - fromTime) / 86400000) + 1;
  if (!isValidDate(from, fromTime) || !isValidDate(to, toTime) || rangeDays < 1 || rangeDays > 90) {
    throw new ApiError(400, "DATE_RANGE", "Choose a date range of 1 to 90 days");
  }

  const [counts, totalStudents] = await Promise.all([
    Attendance.aggregate([
      { $match: { batchId: batch._id, date: { $gte: from, $lte: to } } },
      { $group: { _id: { date: "$date", status: "$status" }, count: { $sum: 1 } } },
    ]),
    StudentProfile.countDocuments({ batchId: batch._id }),
  ]);
  const byDate = new Map();
  for (const row of counts) {
    const dateCounts = byDate.get(row._id.date) || { present: 0, absent: 0, leave: 0 };
    dateCounts[row._id.status] = row.count;
    byDate.set(row._id.date, dateCounts);
  }
  const days = [];
  for (let offset = 0; offset < rangeDays; offset += 1) {
    const day = new Date(fromTime + offset * 86400000).toISOString().slice(0, 10);
    days.push({ date: day, ...(byDate.get(day) || { present: 0, absent: 0, leave: 0 }) });
  }
  return { batchId: String(batch.id), from, to, totalStudents, days };
}

export async function deleteBatchAttendance(actor, batchId) {
  if (actor.role !== "admin") throw new ApiError(403, "FORBIDDEN", "Only an admin can delete attendance");
  const batch = await assertBatchVisible(actor, batchId);
  const result = await Attendance.deleteMany({ batchId: batch._id });
  await cacheDel(cacheKeys.stats);
  await recordAudit(actor.id, "attendance.batch.delete", String(batch.id), { deletedCount: result.deletedCount });
  return { ok: true, deletedCount: result.deletedCount };
}

export async function attendanceSummary(actor, query) {
  if (!canViewBatchAttendance(actor.role)) throw new ApiError(403, "FORBIDDEN", "You cannot view this report");
  if (!query.batchId) throw new ApiError(400, "BATCH", "Choose a batch");
  await assertBatchVisible(actor, query.batchId);
  const from = query.from || todayUtc().slice(0, 8) + "01";
  const to = query.to || todayUtc();
  const rows = await Attendance.aggregate([
    { $match: { batchId: (await Batch.findById(query.batchId))._id, date: { $gte: from, $lte: to } } },
    { $group: { _id: { studentId: "$studentId", status: "$status" }, count: { $sum: 1 } } },
  ]);
  const students = await StudentProfile.find({ batchId: query.batchId }).populate("userId", "name");
  return students.map((profile) => {
    const counts = { present: 0, absent: 0, leave: 0 };
    rows
      .filter((row) => String(row._id.studentId) === String(profile.userId._id || profile.userId))
      .forEach((row) => {
        counts[row._id.status] = row.count;
      });
    return { studentId: String(profile.userId._id || profile.userId), studentName: profile.userId.name || "", ...counts };
  });
}

export async function batchRoster(actor, batchId) {
  if (actor.role === "student") throw new ApiError(403, "FORBIDDEN", "Your batch is available from your dashboard");
  const batch = await assertBatchVisible(actor, batchId);
  const profiles = await StudentProfile.find({ batchId: batch.id })
    .select("userId registrationId")
    .populate("userId", "name email")
    .lean();
  return profiles.map((profile) => ({
    userId: String(profile.userId._id),
    name: profile.userId?.name || "",
    email: profile.userId?.email || "",
    registrationId: profile.registrationId,
  }));
}
