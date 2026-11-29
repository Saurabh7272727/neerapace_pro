import { expect, it } from "vitest";
import { eligibleStudentFilter } from "../src/modules/batches/batchFilters.js";

it("limits batch candidates to unassigned approved students in the batch program", () => {
  expect(eligibleStudentFilter("program-1")).toEqual({
    programId: "program-1",
    admissionStatus: "approved",
    batchId: null,
  });
});
