import { expect, it } from "vitest";
import { filterEligibleStudents } from "../src/features/manage/batchStudentSearch.js";

const students = [
  { name: "Ravi Singh", email: "ravi@example.test", phone: "+91 9876543210", registrationId: "NP-001" },
  { name: "Mina Patel", email: "mina@example.test", phone: "+91 9123456780", registrationId: "NP-002" },
];

it("filters batch candidates by name, email, phone and registration ID", () => {
  expect(filterEligibleStudents(students, "ravi")).toEqual([students[0]]);
  expect(filterEligibleStudents(students, "MINA@EXAMPLE.TEST")).toEqual([students[1]]);
  expect(filterEligibleStudents(students, "9123456780")).toEqual([students[1]]);
  expect(filterEligibleStudents(students, "np-001")).toEqual([students[0]]);
});

it("returns all program candidates for an empty search", () => {
  expect(filterEligibleStudents(students, "  ")).toEqual(students);
});
