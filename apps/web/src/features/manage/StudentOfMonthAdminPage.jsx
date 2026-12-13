import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { studentOfMonthSchema } from "@neerapace/shared";
import { Button, Empty, ErrorNote, Field, PageTitle, Spinner, inputClass } from "../../components/ui.jsx";
import { ImagePicker } from "../../components/ImagePicker.jsx";
import { api, imageUrl } from "../../lib/api.js";

function studentOfMonthErrorMessage(error, action) {
  if (error?.code === "STUDENT_OF_MONTH_EXISTS") return error.message;
  if (error?.code === "UPLOADS_UNAVAILABLE") return "Photo uploads are not configured. Contact the site administrator.";
  if (error?.status === 401) return "Your admin session expired. Sign in again and retry.";
  if (error?.status === 403) return "Admin access is required to manage student of the month.";
  if (error?.status === 0 || error instanceof TypeError) return `Couldn't ${action} because the server couldn't be reached. Check your connection and retry.`;
  if (error?.status >= 500) return `Couldn't ${action} right now. Please retry in a moment.`;
  return error?.message || `Couldn't ${action}. Please check the details and retry.`;
}

export function StudentOfMonthAdminPage() {
  const queryClient = useQueryClient();
  const records = useQuery({
    queryKey: ["student-of-month-manage"],
    queryFn: () => api.get("/student-of-month/manage"),
    staleTime: 15_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  const [editing, setEditing] = useState(null);
  const [file, setFile] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState(null);
  const [successMessage, setSuccessMessage] = useState("");

  const saveRecord = useMutation({
    mutationFn: ({ id, payload }) => id
      ? api.patch(`/student-of-month/${id}`, payload)
      : api.post("/student-of-month", payload),
    onSuccess: async (_result, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["student-of-month-manage"] }),
        queryClient.invalidateQueries({ queryKey: ["student-of-month"] }),
      ]);
      setSuccessMessage(variables.id ? "Student of the month updated." : "Student of the month saved.");
      setEditing(null);
      setFile(null);
      setFormError(null);
    },
  });
  const deleteRecord = useMutation({
    mutationFn: (id) => api.del(`/student-of-month/${id}`),
    onSuccess: async (_result, id) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["student-of-month-manage"] }),
        queryClient.invalidateQueries({ queryKey: ["student-of-month"] }),
      ]);
      if (editing?.id === id) {
        setEditing(null);
        setFile(null);
      }
      setSuccessMessage("Student of the month deleted.");
      setFormError(null);
    },
  });

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form).entries());
    setFormError(null);
    setSuccessMessage("");
    saveRecord.reset();
    deleteRecord.reset();
    if (!editing && !file) {
      setFormError({ message: "Choose a student photo before saving." });
      return;
    }

    setUploading(Boolean(file));
    setUploadProgress(file ? 0 : null);
    try {
      let imageUrlValue = editing?.imageUrl || "";
      let publicId = editing?.publicId || "";
      if (file) {
        const uploaded = await api.upload("banners", file, setUploadProgress);
        imageUrlValue = uploaded.url;
        publicId = uploaded.publicId;
      }
      const parsed = studentOfMonthSchema.safeParse({
        ...fields,
        imageUrl: imageUrlValue,
        publicId,
        published: fields.published === "on",
      });
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const messages = {
          imageUrl: "Choose a valid student photo to upload.",
          studentName: "Student name must be 2 to 80 characters.",
          caption: "Caption must be 200 characters or fewer.",
        };
        setFormError({ message: messages[issue?.path?.[0]] || "Check the student details and try again." });
        return;
      }
      await saveRecord.mutateAsync({ id: editing?.id, payload: parsed.data });
      form.reset();
    } catch (error) {
      setFormError({ message: studentOfMonthErrorMessage(error, editing ? "save student changes" : "save student of the month") });
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  }

  function edit(item) {
    setEditing(item);
    setFile(null);
    setFormError(null);
    setSuccessMessage("");
    saveRecord.reset();
    deleteRecord.reset();
  }

  function remove(item) {
    if (!window.confirm(`Delete the student of the month record for ${item.studentName}?`)) return;
    setSuccessMessage("");
    setFormError(null);
    saveRecord.reset();
    deleteRecord.mutate(item.id);
  }

  const saving = uploading || saveRecord.isPending;

  return (
    <section>
      <PageTitle title="Student of the month" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-fairway">Website spotlight</p>
          <h1 className="mt-1 font-serif text-4xl text-pitch">Student of the month</h1>
        </div>
        <p className="max-w-xl text-sm text-ink/60">Manage the homepage feature. Only one record can be published at a time; save other entries as drafts.</p>
      </div>

      {successMessage ? <p className="mt-4 rounded-xl border border-fairway/20 bg-fairway/5 px-4 py-3 text-sm text-fairway" role="status">{successMessage}</p> : null}
      {records.isError ? (
        <div className="mt-4 flex flex-wrap items-center gap-2" role="alert">
          <ErrorNote error={{ message: studentOfMonthErrorMessage(records.error, "load student records") }} />
          <Button variant="ghost" onClick={() => records.refetch()}>Retry</Button>
        </div>
      ) : null}
      {deleteRecord.isError ? <div className="mt-4"><ErrorNote error={{ message: studentOfMonthErrorMessage(deleteRecord.error, "delete this student record") }} /></div> : null}

      <form key={editing?.id || "new-student-of-month"} className="mt-6 grid gap-4 rounded-3xl border border-line bg-paper p-5 shadow-sm sm:p-7 lg:grid-cols-2" onSubmit={save}>
        <div className="flex flex-wrap items-center justify-between gap-2 lg:col-span-2">
          <h2 className="font-serif text-2xl text-pitch">{editing ? "Edit student feature" : "Add a student feature"}</h2>
          {editing ? <Button variant="ghost" onClick={() => { setEditing(null); setFile(null); setFormError(null); }}>Cancel edit</Button> : null}
        </div>
        <div className="lg:col-span-2">
          <ImagePicker label={saving ? "Uploading photo…" : editing ? "Replace student photo" : "Choose student photo"} file={file} onFileChange={setFile} currentUrl={editing?.imageUrl || ""} disabled={saving} uploadProgress={uploadProgress} />
        </div>
        <Field label="Student name">
          <input className={inputClass} name="studentName" maxLength={80} required defaultValue={editing?.studentName || ""} placeholder="Student name" />
        </Field>
        <Field label="Caption (optional)">
          <input className={inputClass} name="caption" maxLength={200} defaultValue={editing?.caption || ""} placeholder="A short achievement or message" />
        </Field>
        <label className="flex items-center gap-2 text-sm text-ink lg:col-span-2">
          <input name="published" type="checkbox" defaultChecked={editing?.published ?? true} />
          Publish as the current student of the month
        </label>
        <div className="flex flex-wrap items-center gap-3 lg:col-span-2">
          <Button type="submit" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Save student"}</Button>
          {formError ? <ErrorNote error={formError} /> : null}
        </div>
      </form>

      <div className="mt-8 flex items-center justify-between gap-3">
        <h2 className="font-serif text-2xl text-pitch">Student records</h2>
        <span className="rounded-full border border-line bg-paper px-3 py-1 text-xs text-ink/65">{records.data?.length || 0} total</span>
      </div>
      {records.isLoading ? <div className="mt-5"><Spinner /></div> : null}
      {!records.isLoading && !records.isError && !records.data?.length ? <div className="mt-5"><Empty title="No student feature yet" body="Add a photo and publish the student you want featured on the homepage." /></div> : null}
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {(records.data || []).map((item) => (
          <article key={item.id} className="overflow-hidden rounded-3xl border border-line bg-paper shadow-sm">
            <div className="relative aspect-[4/3] bg-pitch/5">
              <img src={imageUrl(item.imageUrl, 720)} alt={`Student of the month: ${item.studentName}`} loading="lazy" decoding="async" className="h-full w-full object-contain" />
              <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-semibold backdrop-blur ${item.published ? "bg-fairway/90 text-white" : "bg-pitch/80 text-cream"}`}>{item.published ? "Live" : "Draft"}</span>
            </div>
            <div className="p-4">
              <h3 className="font-serif text-xl text-pitch">{item.studentName}</h3>
              {item.caption ? <p className="mt-1 line-clamp-2 text-sm text-ink/70">{item.caption}</p> : null}
              <div className="mt-4 flex gap-2 border-t border-line pt-3">
                <Button variant="ghost" className="flex-1 border border-line" onClick={() => edit(item)}>Edit</Button>
                <Button variant="danger" className="flex-1" disabled={deleteRecord.isPending} onClick={() => remove(item)}>{deleteRecord.isPending ? "Deleting…" : "Delete"}</Button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
