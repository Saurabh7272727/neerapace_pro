export function hasGmailDomain(email) {
  const parts = String(email || "").trim().toLowerCase().split("@");
  return parts.length === 2 && Boolean(parts[0]) && parts[1] === "gmail.com";
}
