export function filterEligibleStudents(students, search) {
  const searchTerm = String(search || "").trim().toLowerCase();
  if (!searchTerm) return students;
  return students.filter((student) => (
    `${student.name || ""} ${student.email || ""} ${student.phone || ""} ${student.registrationId || ""}`
      .toLowerCase()
      .includes(searchTerm)
  ));
}
