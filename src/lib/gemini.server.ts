// Server-only Gemini helper (Google Generative Language API, OpenAI-compatible endpoint).
// Never import from client-reachable modules at module scope.

const BASE = "https://generativelanguage.googleapis.com/v1beta/openai";

function getKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not configured");
  return key;
}

export type ChatMsg = { role: "system" | "user" | "assistant"; content: string };

export async function geminiChat(
  messages: ChatMsg[],
  opts: { model?: string } = {},
): Promise<string> {
  const model = opts.model ?? "gemini-2.5-flash";
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getKey()}`,
    },
    body: JSON.stringify({ model, messages }),
  });
  if (!res.ok) {
    const t = await res.text();
    if (res.status === 429) throw new Error("Rate limited — please wait a moment.");
    if (res.status === 402) throw new Error("Gemini quota exhausted.");
    throw new Error(`Gemini failed: ${res.status} ${t.slice(0, 300)}`);
  }
  const json = await res.json();
  return json.choices?.[0]?.message?.content ?? "";
}

export async function geminiEmbed(text: string, dimensions = 1536): Promise<number[]> {
  const res = await fetch(`${BASE}/embeddings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getKey()}`,
    },
    body: JSON.stringify({
      model: "gemini-embedding-001",
      input: text.slice(0, 8000),
      dimensions,
    }),
  });
  if (!res.ok) throw new Error(`Gemini embed failed ${res.status}: ${await res.text()}`);
  const json = await res.json();
  return json.data[0].embedding as number[];
}
