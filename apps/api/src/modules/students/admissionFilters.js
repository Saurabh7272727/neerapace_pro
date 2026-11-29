const DECIDED_STATUSES = new Set(["approved", "rejected"]);

export function matchesAdmissionFilter(profile, filter) {
  if (filter === "review") {
    return profile.userId?.status !== "pending_email" && !DECIDED_STATUSES.has(profile.admissionStatus);
  }
  if (filter === "email") return profile.userId?.status === "pending_email";
  if (filter === "decided") return DECIDED_STATUSES.has(profile.admissionStatus);
  return true;
}

export function admissionFilterCounts(profiles) {
  return {
    all: profiles.length,
    review: profiles.filter((profile) => matchesAdmissionFilter(profile, "review")).length,
    email: profiles.filter((profile) => matchesAdmissionFilter(profile, "email")).length,
    decided: profiles.filter((profile) => matchesAdmissionFilter(profile, "decided")).length,
  };
}
