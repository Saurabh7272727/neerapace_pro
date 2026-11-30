import { expect, it } from "vitest";
import { eligibleStudentFilter, isStudentInBatchProgram } from "../src/modules/batches/batchFilters.js";

it("limits batch candidates to unassigned approved students in the batch program", () => {
  expect(eligibleStudentFilter("program-1")).toEqual({
    programId: "program-1",
    admissionStatus: "approved",
    batchId: null,
  });
});

it("allows assignment only when a student's program matches the batch", () => {
  expect(isStudentInBatchProgram("program-1", "program-1")).toBe(true);
  expect(isStudentInBatchProgram("program-2", "program-1")).toBe(false);
});
