import { cacheAside, cacheDel, cacheKeysByPrefix, cacheSetIfAbsent, getJson } from "../../config/redis.js";
import { cacheKeys } from "../../config/cacheKeys.js";
import { Page, Program, GalleryItem, Banner, StudentOfMonth, Enquiry, Announcement } from "../../models/index.js";
import { ApiError } from "../../utils/ApiError.js";
import { presentProgram } from "../../utils/presenters.js";
import { sanitizePlain, sanitizeRichText } from "../../utils/sanitize.js";
import { pageQuery } from "../../utils/http.js";
import { deleteAcademyImage } from "../../utils/cloudinaryAssets.js";

const ENQUIRY_RECOVERY_PREFIX = "enquiry:deleted:";
const ENQUIRY_RECOVERY_TTL_SECONDS = 48 * 60 * 60;

function presentPage(page) {
  return {
    slug: page.slug,
    title: page.title,
    heroTitle: page.heroTitle || "",
    heroSubtitle: page.heroSubtitle || "",
    bodyHtml: page.bodyHtml || "",
    published: page.published,
  };
}

export async function getPublicPage(slug) {
  return cacheAside(cacheKeys.page(slug), 300, async () => {
    const page = await Page.findOne({ slug, published: true }).select("slug title heroTitle heroSubtitle bodyHtml published").lean();
    if (!page) throw new ApiError(404, "NOT_FOUND", "That page is not available");
    return presentPage(page);
  });
}

export async function listPages() {
  const pages = await Page.find().select("slug title heroTitle heroSubtitle bodyHtml published").sort({ slug: 1 }).lean();
  return pages.map(presentPage);
}

export async function updatePage(slug, input) {
  const page = await Page.findOneAndUpdate(
    { slug },
    {
      title: sanitizePlain(input.title),
      heroTitle: sanitizePlain(input.heroTitle || ""),
      heroSubtitle: sanitizePlain(input.heroSubtitle || ""),
      bodyHtml: sanitizeRichText(input.bodyHtml || ""),
      published: input.published,
    },
    { new: true },
  );
  if (!page) throw new ApiError(404, "NOT_FOUND", "That page does not exist");
  await cacheDel(cacheKeys.page(slug));
  return presentPage(page);
}

export async function listPublicPrograms() {
  return cacheAside(cacheKeys.programs, 300, async () => {
    const programs = await Program.find({ isPublished: true }).select("name description ageGroup scheduleSummary imageUrl imagePublicId isPublished sortOrder").sort({ sortOrder: 1, name: 1 }).lean();
    return programs.map(presentProgram);
  });
}

export async function listAllPrograms() {
  const programs = await Program.find().select("name description ageGroup scheduleSummary imageUrl imagePublicId isPublished sortOrder").sort({ sortOrder: 1, name: 1 }).lean();
  return programs.map(presentProgram);
}

export async function createProgram(input) {
  const program = await Program.create({ ...input, name: sanitizePlain(input.name), description: sanitizePlain(input.description) });
  await cacheDel(cacheKeys.programs);
  return presentProgram(program);
}

export async function updateProgram(id, input) {
  const program = await Program.findByIdAndUpdate(
    id,
    { ...input, name: sanitizePlain(input.name), description: sanitizePlain(input.description) },
    { new: true },
  );
  if (!program) throw new ApiError(404, "NOT_FOUND", "Program not found");
  await cacheDel(cacheKeys.programs);
  return presentProgram(program);
}

export async function removeProgram(id) {
  const program = await Program.findById(id);
  if (!program) throw new ApiError(404, "NOT_FOUND", "Program not found");
  await deleteAcademyImage(program.imagePublicId, "programs");
  await Program.deleteOne({ _id: program._id });
  await cacheDel(cacheKeys.programs);
  return { ok: true };
}

export async function listPublicGallery() {
  return cacheAside(cacheKeys.gallery, 300, async () => {
    const items = await GalleryItem.find({ published: true }).select("src publicId title category date tag name bentoSpan filename sortOrder published createdAt").sort({ createdAt: -1 }).lean();
    return items.map(presentGallery);
  });
}

export async function migrateGalleryFields() {
  await GalleryItem.collection.updateMany({}, [
    { $set: {
      src: { $ifNull: ["$src", "$imageUrl"] },
      title: { $ifNull: ["$title", { $ifNull: ["$filename", { $ifNull: ["$caption", "Academy photograph"] }] }] },
      category: { $ifNull: ["$category", { $ifNull: ["$album", "Academy"] }] },
      date: { $ifNull: ["$date", ""] },
      tag: { $ifNull: ["$tag", ""] },
      name: { $ifNull: ["$name", ""] },
      bentoSpan: { $ifNull: ["$bentoSpan", "standard"] },
      filename: { $ifNull: ["$filename", ""] },
    } },
    { $unset: ["caption", "album", "imageUrl"] },
  ]);
}

export async function listGallery() {
  const items = await GalleryItem.find().select("src publicId title category date tag name bentoSpan filename sortOrder published createdAt").sort({ createdAt: -1 }).lean();
  return items.map(presentGallery);
}

function presentGallery(item) {
  return {
    id: String(item._id),
    src: item.src || item.imageUrl || "",
    publicId: item.publicId || "",
    title: item.title || item.filename || "Academy photograph",
    category: item.category || item.album || "Academy",
    date: item.date || "",
    tag: item.tag || "",
    name: item.name || "",
    bentoSpan: item.bentoSpan || "standard",
    filename: item.filename || "",
    sortOrder: item.sortOrder || 0,
    published: item.published,
  };
}

export async function createGalleryItem(input) {
  const item = await GalleryItem.create({ ...input, title: sanitizePlain(input.title), category: sanitizePlain(input.category || "Academy"), tag: sanitizePlain(input.tag || ""), name: sanitizePlain(input.name || "") });
  await cacheDel(cacheKeys.gallery);
  return presentGallery(item);
}

export async function updateGalleryItem(id, input) {
  const item = await GalleryItem.findByIdAndUpdate(
    id,
    { ...input, title: sanitizePlain(input.title), category: sanitizePlain(input.category || "Academy"), tag: sanitizePlain(input.tag || ""), name: sanitizePlain(input.name || "") },
    { new: true },
  );
  if (!item) throw new ApiError(404, "NOT_FOUND", "Gallery item not found");
  await cacheDel(cacheKeys.gallery);
  return presentGallery(item);
}

export async function removeGalleryItem(id) {
  const item = await GalleryItem.findById(id);
  if (!item) throw new ApiError(404, "NOT_FOUND", "Gallery item not found");
  await deleteAcademyImage(item.publicId, "gallery");
  await GalleryItem.deleteOne({ _id: item._id });
  await cacheDel(cacheKeys.gallery);
  return { ok: true, publicId: item.publicId || "" };
}

function presentBanner(item) {
  return {
    id: String(item._id),
    imageUrl: item.imageUrl,
    publicId: item.publicId || "",
    caption: item.caption || "",
    playerName: item.playerName || "",
    tag: item.tag || "",
    country: item.country || "",
    teamName: item.teamName || "",
    sortOrder: item.sortOrder || 0,
    published: item.published,
  };
}

export async function listPublicBanners() {
  return cacheAside(cacheKeys.banners, 300, async () => {
    const items = await Banner.find({ published: true }).select("imageUrl publicId caption playerName tag country teamName sortOrder published slot createdAt").sort({ sortOrder: 1, createdAt: -1 }).lean();
    return items.map(presentBanner);
  });
}

export async function listBanners() {
  const items = await Banner.find().select("imageUrl publicId caption playerName tag country teamName sortOrder published slot createdAt").sort({ sortOrder: 1, createdAt: -1 }).lean();
  return items.map(presentBanner);
}

function cleanBannerInput(input) {
  return {
    ...input,
    caption: sanitizePlain(input.caption),
    playerName: sanitizePlain(input.playerName),
    tag: sanitizePlain(input.tag || ""),
    country: sanitizePlain(input.country || ""),
    teamName: sanitizePlain(input.teamName || ""),
  };
}

export async function createBanner(input) {
  if (await Banner.countDocuments() >= 5) {
    throw new ApiError(409, "BANNER_LIMIT", "The homepage can show up to five banners. Delete one before adding another.");
  }
  const cleanInput = cleanBannerInput(input);
  for (let slot = 0; slot < 5; slot += 1) {
    try {
      const item = await Banner.create({ ...cleanInput, slot });
      await cacheDel(cacheKeys.banners);
      return presentBanner(item);
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }
  }
  throw new ApiError(409, "BANNER_LIMIT", "The homepage can show up to five banners. Delete one before adding another.");
}

export async function updateBanner(id, input) {
  const item = await Banner.findByIdAndUpdate(id, cleanBannerInput(input), { new: true, runValidators: true });
  if (!item) throw new ApiError(404, "NOT_FOUND", "Banner not found");
  await cacheDel(cacheKeys.banners);
  return presentBanner(item);
}

export async function removeBanner(id) {
  const item = await Banner.findById(id);
  if (!item) throw new ApiError(404, "NOT_FOUND", "Banner not found");
  await deleteAcademyImage(item.publicId, "banners");
  await Banner.deleteOne({ _id: item._id });
  await cacheDel(cacheKeys.banners);
  return { ok: true, publicId: item.publicId || "" };
}

function presentStudentOfMonth(item) {
  return {
    id: String(item._id),
    imageUrl: item.imageUrl,
    publicId: item.publicId || "",
    studentName: item.studentName,
    caption: item.caption || "",
    published: item.published,
  };
}

export async function getPublicStudentOfMonth() {
  return cacheAside(cacheKeys.studentOfMonth, 300, async () => {
    const item = await StudentOfMonth.findOne({ published: true })
      .select("imageUrl publicId studentName caption published")
      .lean();
    return item ? presentStudentOfMonth(item) : null;
  });
}

export async function listStudentOfMonthItems() {
  const items = await StudentOfMonth.find()
    .select("imageUrl publicId studentName caption published createdAt")
    .sort({ published: -1, createdAt: -1 })
    .lean();
  return items.map(presentStudentOfMonth);
}

function cleanStudentOfMonthInput(input) {
  return {
    ...input,
    studentName: sanitizePlain(input.studentName),
    caption: sanitizePlain(input.caption || ""),
  };
}

function throwStudentOfMonthConflict(error) {
  if (error?.code === 11000) {
    throw new ApiError(409, "STUDENT_OF_MONTH_EXISTS", "Only one student of the month can be published at a time. Unpublish the current student first.");
  }
  throw error;
}

export async function createStudentOfMonth(input) {
  try {
    const item = await StudentOfMonth.create(cleanStudentOfMonthInput(input));
    await cacheDel(cacheKeys.studentOfMonth);
    return presentStudentOfMonth(item);
  } catch (error) {
    throwStudentOfMonthConflict(error);
  }
}

export async function updateStudentOfMonth(id, input) {
  try {
    const item = await StudentOfMonth.findByIdAndUpdate(id, cleanStudentOfMonthInput(input), { new: true, runValidators: true });
    if (!item) throw new ApiError(404, "NOT_FOUND", "Student of the month record not found");
    await cacheDel(cacheKeys.studentOfMonth);
    return presentStudentOfMonth(item);
  } catch (error) {
    throwStudentOfMonthConflict(error);
  }
}

export async function removeStudentOfMonth(id) {
  const item = await StudentOfMonth.findById(id);
  if (!item) throw new ApiError(404, "NOT_FOUND", "Student of the month record not found");
  await deleteAcademyImage(item.publicId, "banners");
  await StudentOfMonth.deleteOne({ _id: item._id });
  await cacheDel(cacheKeys.studentOfMonth);
  return { ok: true, publicId: item.publicId || "" };
}

export async function createEnquiry(input) {
  const enquiry = await Enquiry.create({
    name: sanitizePlain(input.name),
    email: input.email,
    phone: input.phone || "",
    message: sanitizePlain(input.message),
  });
  await cacheDel(cacheKeys.stats);
  return { id: String(enquiry.id) };
}

export async function listEnquiries(query) {
  const { page, limit, skip } = pageQuery(query);
  const filter = query.status ? { status: query.status } : {};
  const [items, total] = await Promise.all([
    Enquiry.find(filter).select("name email phone message status createdAt").sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Enquiry.countDocuments(filter),
  ]);
  return {
    items: items.map((item) => ({
      id: String(item._id),
      name: item.name,
      email: item.email,
      phone: item.phone,
      message: item.message,
      status: item.status,
      createdAt: item.createdAt,
    })),
    meta: { page, limit, total },
  };
}

export async function updateEnquiry(id, status) {
  const enquiry = await Enquiry.findByIdAndUpdate(id, { status }, { new: true });
  if (!enquiry) throw new ApiError(404, "NOT_FOUND", "Enquiry not found");
  await cacheDel(cacheKeys.stats);
  return { id: String(enquiry.id), status: enquiry.status };
}

export async function deleteEnquiry(id) {
  const enquiry = await Enquiry.findById(id).lean();
  if (!enquiry) throw new ApiError(404, "NOT_FOUND", "Enquiry not found");
  const recoveryKey = `${ENQUIRY_RECOVERY_PREFIX}${enquiry._id}`;
  const archived = await cacheSetIfAbsent(
    recoveryKey,
    JSON.stringify({ ...enquiry, deletedAt: new Date().toISOString() }),
    ENQUIRY_RECOVERY_TTL_SECONDS,
  );
  if (!archived) throw new ApiError(409, "ENQUIRY_DELETE", "This enquiry is already being deleted. Refresh and try again.");
  let result;
  try {
    result = await Enquiry.deleteOne({ _id: enquiry._id });
  } catch (error) {
    await cacheDel(recoveryKey);
    throw error;
  }
  if (result.deletedCount !== 1) {
    await cacheDel(recoveryKey);
    throw new ApiError(409, "ENQUIRY_DELETE", "Enquiry could not be deleted. Please refresh and try again.");
  }
  await cacheDel(cacheKeys.stats);
  return { id: String(enquiry._id), recoverableForSeconds: ENQUIRY_RECOVERY_TTL_SECONDS };
}

export async function listRecoverableEnquiries() {
  const keys = await cacheKeysByPrefix(ENQUIRY_RECOVERY_PREFIX);
  const records = await Promise.all(keys.map((key) => getJson(key)));
  return records
    .filter((record) => record && record._id && record.deletedAt)
    .map((record) => ({
      id: String(record._id),
      name: record.name,
      email: record.email,
      phone: record.phone || "",
      message: record.message,
      status: record.status,
      createdAt: record.createdAt,
      deletedAt: record.deletedAt,
    }))
    .sort((left, right) => new Date(right.deletedAt) - new Date(left.deletedAt));
}

export async function recoverEnquiry(id) {
  const recoveryKey = `${ENQUIRY_RECOVERY_PREFIX}${id}`;
  const record = await getJson(recoveryKey);
  if (!record || String(record._id) !== String(id)) {
    throw new ApiError(404, "RECOVERY_EXPIRED", "This enquiry is no longer available for recovery.");
  }
  if (await Enquiry.exists({ _id: id })) {
    throw new ApiError(409, "ENQUIRY_EXISTS", "This enquiry already exists.");
  }
  try {
    await Enquiry.create({
      _id: record._id,
      name: record.name,
      email: record.email,
      phone: record.phone || "",
      message: record.message,
      status: record.status,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  } catch (error) {
    if (error?.code === 11000) throw new ApiError(409, "ENQUIRY_EXISTS", "This enquiry has already been restored.");
    throw error;
  }
  await cacheDel(recoveryKey);
  await cacheDel(cacheKeys.stats);
  return { id: String(record._id) };
}

export async function listPublicAnnouncements() {
  return cacheAside(cacheKeys.announcements, 300, async () => {
    const items = await Announcement.find({ publishedAt: { $ne: null }, audience: "all" })
      .select("title body audience batchId publishedAt createdAt").sort({ publishedAt: -1 }).limit(6).lean();
    return items.map(presentAnnouncement);
  });
}

function presentAnnouncement(item) {
  return {
    id: String(item._id),
    title: item.title,
    body: item.body,
    audience: item.audience,
    batchId: item.batchId ? String(item.batchId) : null,
    publishedAt: item.publishedAt,
    createdAt: item.createdAt,
  };
}

export { presentAnnouncement };
