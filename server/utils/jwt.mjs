// Compatibility exports are asynchronous and always cross the durable boundary.
import { createSession, verifySessionToken } from "../services/sessionBoundary.mjs";
export async function signAccessToken(user) {
  return (await createSession({ userId: user.id })).token;
}
export function signRefreshToken() {
  throw new Error("JWT refresh credentials are unsupported; use createSession");
}
export const verifyToken = verifySessionToken;
export const verifyAccessToken = verifySessionToken;