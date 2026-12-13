import mongoose from "mongoose";

const studentOfMonthSchema = new mongoose.Schema(
  {
    imageUrl: { type: String, required: true },
    publicId: { type: String, default: "" },
    studentName: { type: String, required: true, maxlength: 80 },
    caption: { type: String, default: "", maxlength: 200 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true },
);

studentOfMonthSchema.index(
  { published: 1 },
  { unique: true, partialFilterExpression: { published: true } },
);

export const StudentOfMonth = mongoose.model("StudentOfMonth", studentOfMonthSchema);
