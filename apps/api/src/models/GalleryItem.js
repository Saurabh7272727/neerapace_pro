import mongoose from "mongoose";

const gallerySchema = new mongoose.Schema(
  {
    src: { type: String, required: true },
    publicId: { type: String, default: "" },
    title: { type: String, required: true },
    category: { type: String, default: "Academy" },
    date: { type: String, default: "" },
    tag: { type: String, default: "" },
    name: { type: String, default: "" },
    bentoSpan: { type: String, enum: ["wide", "tall", "standard"], default: "standard" },
    filename: { type: String, default: "" },
    sortOrder: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true },
);

gallerySchema.index({ published: 1, createdAt: -1 });

export const GalleryItem = mongoose.model("GalleryItem", gallerySchema);
