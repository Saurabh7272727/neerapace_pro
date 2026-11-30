import mongoose from "mongoose";

const performanceSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    sessionDate: { type: Date, default: Date.now, index: true },
    batch: { type: String, enum: ["U-14", "U-16", "U-19", "Senior"], default: "U-19", index: true },
    category: { type: String, enum: ["Bowling", "Batting", "Fielding", "Fitness", "All-Round"], default: "Bowling" },
    topBowlingSpeed: { type: Number, default: null },
    avgBowlingSpeed: { type: Number, default: null },
    deliveryType: { type: String, default: "Stock Ball" },
    performanceRating: { type: Number, required: true, min: 1, max: 10 },
    fitnessScore: { type: Number, default: null },
    coachRemarks: { type: String, default: "" },
  },
  { timestamps: true },
);

performanceSchema.index({ studentId: 1, sessionDate: -1 });

export const Performance = mongoose.model("Performance", performanceSchema);
