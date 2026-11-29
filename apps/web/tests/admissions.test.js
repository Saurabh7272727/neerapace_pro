import { expect, it } from "vitest";
import { admissionsPagePath } from "../src/features/manage/admissionsQuery.js";

it("requests the selected admissions page with the API page size", () => {
  expect(admissionsPagePath(2, "", "all")).toBe("/admissions?page=2&limit=20");
});

it("searches all admissions through the paginated API query", () => {
  expect(admissionsPagePath(1, "  Ravi Kumar  ", "all")).toBe("/admissions?page=1&limit=20&q=Ravi+Kumar");
});

it("sends admission filters to the server so filters include unloaded pages", () => {
  expect(admissionsPagePath(1, "", "review")).toBe("/admissions?page=1&limit=20&filter=review");
});
