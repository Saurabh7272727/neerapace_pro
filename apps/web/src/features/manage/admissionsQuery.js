export function admissionsPagePath(page, search, filter) {
  const params = new URLSearchParams({
    page: String(page),
    limit: "20",
  });
  const query = search.trim();
  if (query) params.set("q", query);
  if (filter !== "all") params.set("filter", filter);
  return `/admissions?${params}`;
}
