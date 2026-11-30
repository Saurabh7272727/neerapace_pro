import { Router } from "express";
import {
  createPerformanceSchema,
  performanceDirectoryQuerySchema,
  updatePerformanceSchema,
} from "@neerapace/shared";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import * as performance from "./performance.service.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

const router = Router();
const staff = [requireAuth, requireRole("admin", "coach")];

router.get("/me", requireAuth, requireRole("student"), asyncHandler(async (req, res) => {
  res.json({ data: await performance.getStudentPerformanceSummary(req.user.id) });
}));

router.get("/directory", ...staff, validateQuery(performanceDirectoryQuerySchema), asyncHandler(async (req, res) => {
  res.json({ data: await performance.listDirectorySummary(req.query, req.user) });
}));

router.get("/student/:studentId", ...staff, asyncHandler(async (req, res) => {
  res.json({ data: await performance.getStudentPerformanceSummary(req.params.studentId, 20, req.user) });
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
