import mongoose from "mongoose";
import { Batch, Performance, StudentProfile, User } from "../../models/index.js";
import { ApiError } from "../../utils/ApiError.js";
import { sanitizePlain } from "../../utils/sanitize.js";

const batchOptions = ["U-14", "U-16", "U-19", "Senior"];

function assertObjectId(id, label = "record") {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "INVALID_ID", `Invalid ${label} id`);
  }
}

function roundOne(value) {
  return value == null ? null : Math.round(value * 10) / 10;
}

function presentRecord(record) {
  const student = record.studentId && typeof record.studentId === "object" ? record.studentId : null;
  const recorder = record.recordedBy && typeof record.recordedBy === "object" ? record.recordedBy : null;
  return {
    id: String(record._id),
    studentId: String(student?._id || record.studentId),
    studentName: student?.name || "",
    recordedBy: recorder ? { id: String(recorder._id), name: recorder.name || "" } : String(record.recordedBy),
    sessionDate: record.sessionDate,
    batch: record.batch,
    category: record.category,
    topBowlingSpeed: record.topBowlingSpeed ?? null,
    avgBowlingSpeed: record.avgBowlingSpeed ?? null,
    deliveryType: record.deliveryType,
    performanceRating: record.performanceRating,
    fitnessScore: record.fitnessScore ?? null,
    coachRemarks: record.coachRemarks || "",
  };
}

async function populatedRecord(id) {
  const record = await Performance.findById(id)
    .populate("studentId", "name")
    .populate("recordedBy", "name role")
    .lean();
  return record ? presentRecord(record) : null;
}

async function assertCoachCanAccessStudent(actorUser, studentId, knownProfile = null, notFound = {}) {
  if (actorUser?.role !== "coach") return;
  const errorCode = notFound.code || "STUDENT_NOT_FOUND";
  const errorMessage = notFound.message || "Student not found";
  const throwNotFound = () => {
    throw new ApiError(404, errorCode, errorMessage);
  };

  const batches = await Batch.find({ coachIds: actorUser.id, deletedAt: null }).select("_id");
  const batchIds = batches.map((batch) => batch._id || batch.id);
  if (!batchIds.length) throwNotFound();

  const profile = knownProfile || await StudentProfile.findOne({
    userId: studentId,
    batchId: { $in: batchIds },
    admissionStatus: "approved",
  }).select("_id");
  if (!profile || knownProfile && profile.admissionStatus !== "approved") {
    throwNotFound();
  }
  if (knownProfile && !batchIds.some((batchId) => String(batchId) === String(profile.batchId?._id || profile.batchId))) {
    throwNotFound();
  }
}

async function getCoachStudentProfiles(actorUser) {
  const batches = await Batch.find({ coachIds: actorUser.id, deletedAt: null }).select("_id");
  const batchIds = batches.map((batch) => batch._id || batch.id);
  if (!batchIds.length) return [];
  return StudentProfile.find({
    batchId: { $in: batchIds },
    admissionStatus: "approved",
  }).select("userId batchId registrationId").populate("batchId", "name").lean();
}

export async function createRecord(actorUser, payload) {
  const student = await User.findOne({
    _id: payload.studentId,
    role: "student",
    deletedAt: null,
  }).select("_id");
  if (!student) throw new ApiError(404, "STUDENT_NOT_FOUND", "Student not found");

  const profile = await StudentProfile.findOne({ userId: student._id })
    .select("batchId admissionStatus")
    .populate("batchId", "name")
    .lean();
  await assertCoachCanAccessStudent(actorUser, student._id, profile);
  const profileBatch = profile?.batchId?.name;
  const batch = payload.batch || (batchOptions.includes(profileBatch) ? profileBatch : undefined);
  const record = await Performance.create({
    ...payload,
    ...(batch ? { batch } : {}),
    studentId: student._id,
    recordedBy: actorUser.id || actorUser._id,
    coachRemarks: sanitizePlain(payload.coachRemarks || ""),
  });
  return populatedRecord(record._id);
}

export async function updateRecord(actorUser, recordId, payload) {
  assertObjectId(recordId);
  if (actorUser?.role === "coach") {
    const existing = await Performance.findById(recordId).select("studentId");
    if (!existing) throw new ApiError(404, "NOT_FOUND", "Performance record not found");
    await assertCoachCanAccessStudent(actorUser, existing.studentId, null, {
      code: "NOT_FOUND",
      message: "Performance record not found",
    });
  }
  const update = { ...payload };
  if (Object.hasOwn(update, "coachRemarks")) update.coachRemarks = sanitizePlain(update.coachRemarks || "");
  const record = await Performance.findByIdAndUpdate(recordId, update, {
    new: true,
    runValidators: true,
  });
  if (!record) throw new ApiError(404, "NOT_FOUND", "Performance record not found");
  return populatedRecord(record._id);
}

export async function deleteRecord(actorUser, recordId) {
  assertObjectId(recordId);
  if (actorUser?.role === "coach") {
    const existing = await Performance.findById(recordId).select("studentId");
    if (!existing) throw new ApiError(404, "NOT_FOUND", "Performance record not found");
    await assertCoachCanAccessStudent(actorUser, existing.studentId, null, {
      code: "NOT_FOUND",
      message: "Performance record not found",
    });
  }
  const record = await Performance.findByIdAndDelete(recordId).select("_id");
  if (!record) throw new ApiError(404, "NOT_FOUND", "Performance record not found");
  return { id: String(record._id) };
}

export async function getStudentPerformanceSummary(studentId, limit = 20, actorUser = null) {
  assertObjectId(studentId, "student");
  await assertCoachCanAccessStudent(actorUser, studentId);
  const [records, student] = await Promise.all([
    Performance.find({ studentId }).sort({ sessionDate: -1, _id: -1 }).lean(),
    User.findOne({ _id: studentId, role: "student", deletedAt: null }).select("name").lean(),
  ]);
  if (!student) throw new ApiError(404, "STUDENT_NOT_FOUND", "Student not found");

  const speeds = records
    .map((record) => record.avgBowlingSpeed ?? record.topBowlingSpeed)
    .filter((speed) => typeof speed === "number");
  const rated = records.map((record) => record.performanceRating).filter((rating) => typeof rating === "number");
  const speedRecords = records.filter((record) => record.topBowlingSpeed != null);
  const latestTopSpeed = speedRecords[0]?.topBowlingSpeed ?? null;
  const previousTopSpeed = speedRecords[1]?.topBowlingSpeed ?? null;
  const trendPoints = records
    .slice(0, 8)
    .reverse()
    .map((record) => ({
      sessionDate: record.sessionDate,
      speed: record.topBowlingSpeed ?? record.avgBowlingSpeed ?? null,
    }));

  return {
    student: { id: String(student._id), name: student.name },
    peakSpeed: records.reduce(
      (peak, record) => (record.topBowlingSpeed == null ? peak : Math.max(peak ?? record.topBowlingSpeed, record.topBowlingSpeed)),
      null,
    ),
    overallAvgSpeed: speeds.length ? roundOne(speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length) : null,
    latestSpeed: latestTopSpeed,
    speedDelta: latestTopSpeed == null || previousTopSpeed == null ? null : roundOne(latestTopSpeed - previousTopSpeed),
    avgRating: rated.length ? roundOne(rated.reduce((sum, rating) => sum + rating, 0) / rated.length) : null,
    totalSessions: records.length,
    trendPoints,
    records: records.slice(0, Math.max(0, limit)).map(presentRecord),
  };
}

export async function listDirectorySummary({ batch, search = "" } = {}, actorUser = null) {
  const coachProfiles = actorUser?.role === "coach" ? await getCoachStudentProfiles(actorUser) : null;
  const userFilter = { role: "student", deletedAt: null };
  if (coachProfiles) userFilter._id = { $in: coachProfiles.map((profile) => profile.userId) };
  const users = await User.find(userFilter)
    .select("name email status")
    .sort({ name: 1 })
    .lean();
  if (!users.length) return [];

  const userIds = users.map((user) => user._id);
  const [profiles, aggregates] = await Promise.all([
    coachProfiles || StudentProfile.find({ userId: { $in: userIds } }).select("userId batchId registrationId").populate("batchId", "name").lean(),
    Performance.aggregate([
      { $match: { studentId: { $in: userIds } } },
      { $sort: { sessionDate: -1, _id: -1 } },
      {
        $group: {
          _id: "$studentId",
          peakSpeed: { $max: "$topBowlingSpeed" },
          overallAvgSpeed: { $avg: { $ifNull: ["$avgBowlingSpeed", "$topBowlingSpeed"] } },
          totalSessions: { $sum: 1 },
          lastSessionDate: { $first: "$sessionDate" },
          latestRating: { $first: "$performanceRating" },
        },
      },
    ]),
  ]);

  const profileByUser = new Map(profiles.map((profile) => [String(profile.userId), profile]));
  const aggregateByUser = new Map(aggregates.map((item) => [String(item._id), item]));
  const normalizedSearch = search.trim().toLocaleLowerCase();
  return users
    .map((user) => {
      const profile = profileByUser.get(String(user._id));
      const batchName = profile?.batchId?.name || "";
      const aggregate = aggregateByUser.get(String(user._id));
      return {
        id: String(user._id),
        name: user.name,
        email: user.email,
        status: user.status,
        registrationId: profile?.registrationId || "",
        batch: batchName,
        peakSpeed: aggregate?.peakSpeed ?? null,
        overallAvgSpeed: roundOne(aggregate?.overallAvgSpeed ?? null),
        totalSessions: aggregate?.totalSessions || 0,
        lastSessionDate: aggregate?.lastSessionDate || null,
        latestRating: aggregate?.latestRating ?? null,
      };
    })
    .filter((student) => !batch || student.batch === batch)
    .filter((student) => !normalizedSearch || `${student.name} ${student.email} ${student.registrationId}`.toLocaleLowerCase().includes(normalizedSearch));
}
