import crypto from "node:crypto";

const secret = () => process.env.YMARKET_LICENSE_SECRET || "";
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const sign = (value: string) => crypto.createHmac("sha256", secret()).update(value).digest("base64url");

function createToken(payload: Record<string, unknown>) {
  const body = encode(payload);
  return `${body}.${sign(body)}`;
}

function readToken(token: string) {
  const [body, signature] = String(token || "").split(".");
  const expected = sign(body || "");
  if (!body || !signature || signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try { return JSON.parse(Buffer.from(body, "base64url").toString("utf8")); } catch { return null; }
}

export default function handler(req: any, res: any) {
  if (req.method === "GET") {
    return res.status(200).json({ service: "YMARKET License API", status: "online", actions: ["validate", "issue"] });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!secret()) return res.status(500).json({ error: "License service is not configured" });
  const { action, token, deviceId, licenseId, customerName, expiresAt, developerPassword } = req.body || {};
  if (action === "issue") {
    if (developerPassword !== "yrcode") return res.status(401).json({ error: "Developer authorization failed" });
    const expiry = Number(expiresAt);
    if (!deviceId || !licenseId || !Number.isFinite(expiry)) return res.status(400).json({ error: "Missing license fields" });
    return res.json({ success: true, token: createToken({ licenseId, customerName: customerName || "YMARKET", deviceId, expiresAt: expiry, issuedAt: Date.now() }) });
  }
  if (action === "validate") {
    const payload = readToken(token);
    if (!payload) return res.status(401).json({ active: false, error: "Invalid license token" });
    if (payload.deviceId !== deviceId) return res.status(403).json({ active: false, error: "License is bound to another device" });
    if (Number(payload.expiresAt) <= Date.now()) return res.status(403).json({ active: false, error: "License expired", expiresAt: payload.expiresAt });
    return res.json({ active: true, licenseId: payload.licenseId, customerName: payload.customerName, expiresAt: payload.expiresAt });
  }
  return res.status(400).json({ error: "Unknown license action" });
}
