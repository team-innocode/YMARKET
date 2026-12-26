const licenseFunctionUrl = process.env.YMARKET_LICENSE_FUNCTION_URL || "https://wxnuzpjttdfbnsourvlq.supabase.co/functions/v1/ymarket-license";

export default async function handler(req: any, res: any) {
  if (req.method === "GET") {
    return res.status(200).json({ service: "YMARKET License API", status: "online", actions: ["validate", "issue"] });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  try {
    const response = await fetch(licenseFunctionUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req.body || {}),
    });
    return res.status(response.status).json(await response.json());
  } catch (error: any) {
    return res.status(503).json({ error: `License database unavailable: ${error.message}` });
  }
}
