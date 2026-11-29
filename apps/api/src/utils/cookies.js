import crypto from "node:crypto";
import { env } from "../config/env.js";

function base() {
  return { secure: env.COOKIE_SECURE, sameSite: "lax" };
}

export function setAuthCookies(res, { access, refresh, csrf, accessTtlSeconds, refreshTtlSeconds }) {
  const shared = base();
  const accessMaxAge = (accessTtlSeconds || env.ACCESS_TTL_SECONDS) * 1000;
  const refreshMaxAge = (refreshTtlSeconds || env.REFRESH_TTL_SECONDS) * 1000;
  res.cookie("np_access", access, { ...shared, httpOnly: true, maxAge: accessMaxAge, path: "/" });
  res.cookie("np_refresh", refresh, { ...shared, httpOnly: true, maxAge: refreshMaxAge, path: "/api/auth" });
  res.cookie("np_csrf", csrf, { ...shared, httpOnly: false, maxAge: refreshMaxAge, path: "/" });
}

export function clearAuthCookies(res) {
  const shared = base();
  res.clearCookie("np_access", { ...shared, httpOnly: true, path: "/" });
  res.clearCookie("np_refresh", { ...shared, httpOnly: true, path: "/api/auth" });
  res.clearCookie("np_csrf", { ...shared, httpOnly: false, path: "/" });
}

export function newCsrfToken() {
  return crypto.randomBytes(24).toString("hex");
}
