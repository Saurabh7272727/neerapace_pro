export const ADMIN_DIRECTORY_STATUSES = Object.freeze(["active", "suspended", "pending_approval"]);

function escapedSearchTerm(query) {
  return String(query).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsTerm(query) {
  return { $regex: escapedSearchTerm(query), $options: "i" };
}

export function buildStudentUserSearch(query, includeContactFields = false) {
  const term = containsTerm(query);
  if (!includeContactFields) return { name: term };
  return {
    $or: [
      { name: term },
      { email: term },
      { phone: term },
    ],
  };
}

export function buildStudentProfileSearch(query, userIds, programIds = []) {
  return [
    { registrationId: containsTerm(query) },
    { userId: { $in: userIds } },
    ...(programIds.length ? [{ programId: { $in: programIds } }] : []),
  ];
}

export function buildStudentProgramSearch(query) {
  return { name: containsTerm(query) };
}
