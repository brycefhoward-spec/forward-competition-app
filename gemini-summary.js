export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: "Missing GEMINI_API_KEY" });
    }

    const body = req.body || {};
    const prompt = `
You are helping prepare an executive solid waste market analysis.

Write a concise executive summary based on this disposal competition model.

Inputs:
${JSON.stringify(body, null, 2)}

Output:
- 1 short executive summary paragraph
- 3 recommendation lines
- Focus on competition between Lovelace, North County, and Forward
- Mention cost sensitivity, routing assumptions, and operational implications
`;

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      return res.status(response.status).json({ error: errorText });
    }

    const data = await response.json();
    const summary =
      data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("\n") ||
      "No summary returned.";

    return res.status(200).json({ summary });
  } catch (error) {
    return res.status(500).json({
      error: error instanceof Error ? error.message : "Unknown server error",
    });
  }
}
