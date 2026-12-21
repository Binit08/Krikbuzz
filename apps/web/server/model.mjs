export async function model(
  system,
  input,
  { timeout = 3500, maxTokens = 100 } = {},
) {
  if (!process.env.GROQ_API_KEY) return null;
  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.GROQ_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "llama-3.1-8b-instant",
        messages: [
          { role: "system", content: system },
          { role: "user", content: JSON.stringify(input) },
        ],
        temperature: 0,
        max_completion_tokens: maxTokens,
      }),
      signal: AbortSignal.timeout(timeout),
    },
  );
  if (!response.ok)
    throw new Error("Model request returned " + response.status);
  const { choices } = await response.json();
  const output = choices?.[0]?.message?.content?.trim();
  if (!output) throw new Error("Model response was empty");
  return output;
}
