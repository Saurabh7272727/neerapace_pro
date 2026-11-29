import { expect, it } from "vitest";
import { admissionFilterCounts, matchesAdmissionFilter } from "../src/modules/students/admissionFilters.js";

const profiles = [
  { admissionStatus: "submitted", userId: { status: "pending_email" } },
  { admissionStatus: "under_review", userId: { status: "pending_approval" } },
  { admissionStatus: "approved", userId: { status: "active" } },
  { admissionStatus: "rejected", userId: { status: "rejected" } },
];

it("counts each admission category across the full filtered result set", () => {
  expect(admissionFilterCounts(profiles)).toEqual({ all: 4, review: 1, email: 1, decided: 2 });
});

it("applies the same admission filter rules as the existing admission UI", () => {
  expect(profiles.filter((profile) => matchesAdmissionFilter(profile, "review"))).toEqual([profiles[1]]);
  expect(profiles.filter((profile) => matchesAdmissionFilter(profile, "email"))).toEqual([profiles[0]]);
  expect(profiles.filter((profile) => matchesAdmissionFilter(profile, "decided"))).toEqual(profiles.slice(2));
});
