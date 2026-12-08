import { timingSafeEqual } from "node:crypto";

export function isWebsiteGenerateAuthorized(pathname, suppliedToken, expectedToken) {
  if (pathname !== "/v1/generate") return false;
  if (typeof expectedToken !== "string" || !/^[a-f0-9]{64}$/.test(expectedToken)) return false;
  if (typeof suppliedToken !== "string") return false;
  const expected = Buffer.from(expectedToken, "utf8");
  const supplied = Buffer.from(suppliedToken, "utf8");
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}
