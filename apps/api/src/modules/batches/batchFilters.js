export function eligibleStudentFilter(programId) {
  return {
    programId,
    admissionStatus: "approved",
    batchId: null,
  };
}

export function isStudentInBatchProgram(studentProgramId, batchProgramId) {
  return String(studentProgramId) === String(batchProgramId);
}
