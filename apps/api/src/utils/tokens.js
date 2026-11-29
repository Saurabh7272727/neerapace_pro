import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export function signAccess(payload, expiresIn = env.JWT_ACCESS_TTL) {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn });
}

export function signRefresh(payload, expiresIn = env.JWT_REFRESH_TTL) {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn });
}

export function verifyAccess(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET);
}

export function verifyRefresh(token) {
  return jwt.verify(token, env.JWT_REFRESH_SECRET);
}
