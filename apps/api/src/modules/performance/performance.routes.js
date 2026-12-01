import { Router } from "express";
import {
  createPerformanceSchema,
  performanceDirectoryQuerySchema,
  performanceRecordsQuerySchema,
  performanceVisibilitySchema,
  updatePerformanceSchema,
} from "@neerapace/shared";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import * as performance from "./performance.service.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

const router = Router();
const staff = [requireAuth, requireRole("admin", "coach")];

router.get("/public", asyncHandler(async (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ data: await performance.listPublicPerformance() });
}));

router.get("/me", requireAuth, requireRole("student"), validateQuery(performanceRecordsQuerySchema), asyncHandler(async (req, res) => {
  res.json({ data: await performance.getStudentPerformanceSummary(req.user.id, req.query.limit, null, req.query.offset) });
}));

router.get("/directory", ...staff, validateQuery(performanceDirectoryQuerySchema), asyncHandler(async (req, res) => {
  res.json({ data: await performance.listDirectorySummary(req.query, req.user) });
}));

router.patch("/student/:studentId/public", requireAuth, requireRole("admin"), validateBody(performanceVisibilitySchema), asyncHandler(async (req, res) => {
  res.json({ data: await performance.setPerformanceVisibility(req.params.studentId, req.body.isPublic) });
}));

router.get("/student/:studentId", ...staff, validateQuery(performanceRecordsQuerySchema), asyncHandler(async (req, res) => {
  res.json({ data: await performance.getStudentPerformanceSummary(req.params.studentId, req.query.limit, req.user, req.query.offset) });
}));

router.post("/", ...staff, validateBody(createPerformanceSchema), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await performance.createRecord(req.user, req.body) });
}));

router.patch("/:id", ...staff, validateBody(updatePerformanceSchema), asyncHandler(async (req, res) => {
  res.json({ data: await performance.updateRecord(req.user, req.params.id, req.body) });
}));

router.delete("/:id", ...staff, asyncHandler(async (req, res) => {
  res.json({ data: await performance.deleteRecord(req.user, req.params.id) });
}));

export default router;
