export const modelConfigured = () => Boolean(process.env.GEMINI_API_KEY);

export class ModelSafetyError extends Error {}

export async function model(
  system,
  input,
  { timeout = 3500, maxTokens = 100, json = false } = {},
) {
  if (!modelConfigured()) return null;
  const name = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  if (!/^gemini-[a-z0-9.-]+$/.test(name))
    throw new Error("Invalid Gemini model name");
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" +
      name +
      ":generateContent",
    {
      method: "POST",
      headers: {
        "x-goog-api-key": process.env.GEMINI_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: JSON.stringify(input) }] }],
        generationConfig: {
          temperature: 0,
          ...(json ? { responseMimeType: "application/json" } : {}),
          maxOutputTokens: Math.max(128, maxTokens),
          ...(name.startsWith("gemini-3")
            ? { thinkingConfig: { thinkingLevel: "minimal" } }
            : {}),
        },
      }),
      signal: AbortSignal.timeout(timeout),
    },
  );
  if (!response.ok)
    throw new Error("Gemini request returned " + response.status);
  const result = await response.json();
  const candidate = result.candidates?.[0];
  if (
    result.promptFeedback?.blockReason === "SAFETY" ||
    candidate?.finishReason === "SAFETY"
  )
    throw new ModelSafetyError("Gemini safety filter blocked this request");
  const output = candidate?.content?.parts
    ?.filter(({ thought }) => !thought)
    .map(({ text }) => text ?? "")
    .join("")
    .trim();
  if (!output) throw new Error("Gemini response was empty");
  return output;
}
