import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const STATE_INSTRUCTIONS: Record<string, string> = {
  focused:
    "The learner is in deep flow. Give a CRISP, information-dense explanation. Include nuance, edge cases, and one challenging follow-up question. Markdown allowed.",
  confused:
    "The learner is CONFUSED. Use the simplest possible analogy first (like explaining to a 12-year-old). Use very short sentences. Define every term. End with: 'Does this part click? If not, tell me which word felt fuzzy.'",
  overloaded:
    "The learner is OVERLOADED. Strip everything to ONE single idea. Maximum 4 short sentences. No code unless absolutely essential. No lists longer than 3 items. End with: 'Take a breath — ready for the next idea?'",
  stressed:
    "The learner is STRESSED. Lead with reassurance ('You're doing fine — let's slow down'). Then give a calm, gentle 2-3 sentence orientation. Suggest a 30-second breathing break before continuing.",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const { content, state, question, mode, prefs, history, kind } = await req.json();
    const safeContent = String(content ?? "").slice(0, 12000);
    const safeQuestion = String(question ?? "").slice(0, 1500);
    const safeState = String(state ?? "focused");
    const safeMode = String(mode ?? "student");
    const safeKind = String(kind ?? "explain"); // "explain" | "chat"
    const safeHistory: Array<{ role: "user" | "assistant"; content: string }> = Array.isArray(history)
      ? history.slice(-10).map((m: any) => ({
          role: m?.role === "assistant" ? "assistant" : "user",
          content: String(m?.content ?? "").slice(0, 4000),
        }))
      : [];
    const safeTopic = String(prefs?.topic ?? "").slice(0, 200);
    const safeGoal = String(prefs?.goal ?? "").slice(0, 300);
    const safeTone = String(prefs?.tone ?? "neutral");

    const styleHint =
      safeMode === "five"
        ? "Speak like you would to a 5-year-old."
        : safeMode === "beginner"
          ? "Speak to an absolute beginner."
          : safeMode === "developer"
            ? "Speak to an experienced developer."
            : "Speak to a curious student.";

    const toneHint =
      safeTone === "gentle"
        ? "Tone: warm, patient, reassuring. Use encouraging language."
        : safeTone === "rigorous"
          ? "Tone: precise, technical, terminology-correct. Don't dumb things down unless the state demands it."
          : "Tone: clear and balanced.";

    const stateInstruction = STATE_INSTRUCTIONS[safeState] ?? STATE_INSTRUCTIONS.focused;

    const learnerContext = [
      safeTopic && `The learner's chosen topic is: "${safeTopic}".`,
      safeGoal && `Their specific goal is: "${safeGoal}".`,
      safeTopic && "Stay tightly on this topic. If the uploaded content drifts, bring it back.",
    ].filter(Boolean).join(" ");

    const systemPrompt = `You are FlowState, a real-time adaptive tutor that watches a learner's facial expression and adjusts how it teaches.

CURRENT STATE: ${safeState.toUpperCase()}
LEARNING LEVEL: ${safeMode}

${stateInstruction}
${styleHint}
${toneHint}
${learnerContext}

Rules:
- Never mention "based on your facial expression" — just adapt naturally.
- Use markdown. Code blocks where helpful.
- Be warm, never robotic.`;

    const userPrompt = safeQuestion
      ? `Question: ${safeQuestion}\n\nReference material the learner uploaded:\n"""\n${safeContent}\n"""`
      : safeContent
        ? `Explain the following content the learner uploaded, adapted to their current cognitive state:\n"""\n${safeContent}\n"""`
        : `The learner hasn't uploaded anything yet. Give a short, useful starting explanation about ${safeTopic || "their chosen topic"}${safeGoal ? ` so they can ${safeGoal}` : ""}.`;

    // Build messages — for chat, use prior history; for explain, single-shot.
    const messages = safeKind === "chat"
      ? [
          { role: "system", content: systemPrompt + "\n\nYou are in CHAT mode. Keep replies focused, conversational, and shaped by the learner's CURRENT STATE. Use short paragraphs. Use markdown when helpful." },
          ...safeHistory,
          { role: "user", content: safeQuestion || "Continue helping me." },
        ]
      : [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ];

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages,
        stream: true,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded — please wait a moment and try again." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI credits exhausted — add funds in Settings → Workspace → Usage." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(JSON.stringify({ error: "AI gateway error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("explain error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
