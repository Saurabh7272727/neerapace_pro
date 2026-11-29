import { expect, it } from "vitest";
import { ADMIN_DIRECTORY_STATUSES, buildStudentProfileSearch, buildStudentProgramSearch, buildStudentUserSearch } from "../src/modules/students/studentSearch.js";

it("limits the admin student directory to the requested account statuses", () => {
  expect(ADMIN_DIRECTORY_STATUSES).toEqual(["active", "suspended", "pending_approval"]);
});

it("keeps name search and adds email and phone for the admin directory", () => {
  expect(buildStudentUserSearch("Alex", true)).toEqual({
    $or: [
      { name: { $regex: "Alex", $options: "i" } },
      { email: { $regex: "Alex", $options: "i" } },
      { phone: { $regex: "Alex", $options: "i" } },
    ],
  });
  expect(buildStudentUserSearch("Alex")).toEqual({ name: { $regex: "Alex", $options: "i" } });
});

it("matches every student in a program while treating search text literally", () => {
  expect(buildStudentProfileSearch("U-16", ["user-1"], ["program-1"])).toEqual([
    { registrationId: { $regex: "U-16", $options: "i" } },
    { userId: { $in: ["user-1"] } },
    { programId: { $in: ["program-1"] } },
  ]);
  expect(buildStudentUserSearch("a+b", true).$or[0].name.$regex).toBe("a\\+b");
  expect(buildStudentProgramSearch("U-16")).toEqual({ name: { $regex: "U-16", $options: "i" } });
});
