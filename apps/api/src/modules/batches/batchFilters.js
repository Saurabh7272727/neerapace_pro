export function eligibleStudentFilter(programId) {
  return {
    programId,
    admissionStatus: "approved",
    batchId: null,
  };
}
