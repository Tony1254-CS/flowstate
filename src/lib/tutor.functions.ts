import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const messageSchema = z.object({
  courseId: z.string().uuid(),
  segmentId: z.string().uuid().optional(),
  liveState: z.enum(["focused", "confused", "overloaded", "stressed"]).default("focused"),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) })).max(20),
});

const stateHint: Record<string, string> = {
  focused: "The learner is focused. You may add nuance and one deeper aside.",
  confused: "The learner looks confused. Prefer a plain-language analogy, define jargon, and split into ordered steps.",
  overloaded: "The learner looks overloaded. Answer in at most 4 short sentences. No lists. No jargon.",
  stressed: "The learner looks stressed. Reassure briefly, keep to 3 short sentences, avoid new terminology.",
};

async function embedQuery(text: string): Promise<number[]> {
  const { embedText } = await import("./embeddings.server");
  return embedText(text);
}

export const tutorReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => messageSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const lastUser = [...data.history].reverse().find((m) => m.role === "user");
    if (!lastUser) throw new Error("No user message");

    // 1. Retrieve top-6 segments from this course
    let contextChunks: { text: string; page_number: number | null; start_sec: number | null; end_sec: number | null }[] = [];
    try {
      const emb = await embedQuery(lastUser.content);
      const { data: matches } = await supabase.rpc("match_segments", {
        _course_id: data.courseId,
        _query_embedding: emb as unknown as string, // pgvector accepts array via PostgREST cast
        _match_count: 6,
      });
      contextChunks = (matches ?? []).map((m: any) => ({
        text: m.text ?? "",
        page_number: m.page_number,
        start_sec: m.start_sec,
        end_sec: m.end_sec,
      }));
    } catch (e) {
      // If embeddings fail (missing embeddings table rows, quota, etc.) fall back to segment order
      const { data: segs } = await supabase
        .from("segments")
        .select("text, page_number, start_sec, end_sec, lessons!inner(course_id)")
        .eq("lessons.course_id", data.courseId)
        .limit(6);
      contextChunks = (segs ?? []).map((s: any) => ({
        text: s.text ?? "",
        page_number: s.page_number,
        start_sec: s.start_sec,
        end_sec: s.end_sec,
      }));
    }

    const contextText = contextChunks
      .map((c, i) => {
        const loc = c.page_number != null ? `p.${c.page_number}` : c.start_sec != null ? `${c.start_sec}s` : `#${i + 1}`;
        return `[${loc}] ${c.text}`;
      })
      .join("\n\n---\n\n") || "(No course material found for this query.)";

    const system = `You are the student's course tutor. Answer ONLY from the "Course material" below. If the answer isn't there, say "That's not covered in this course yet — you might ask your instructor." Never invent facts.

Adaptation hint: ${stateHint[data.liveState]}

Course material:
${contextText}`;

    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("AI not configured");

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Lovable-API-Key": key },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: system },
          ...data.history.map((m) => ({ role: m.role, content: m.content })),
        ],
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      if (res.status === 429) throw new Error("Rate limited — please wait a moment.");
      if (res.status === 402) throw new Error("AI credits exhausted.");
      throw new Error(`Tutor failed: ${res.status} ${t.slice(0, 200)}`);
    }
    const json = await res.json();
    const content = json.choices?.[0]?.message?.content ?? "";
    return { content, citationsUsed: contextChunks.length };
  });

// Embedding backfill — called after adding a lesson so RAG works
export const embedLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { lessonId: string }) => z.object({ lessonId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: segs } = await supabase
      .from("segments")
      .select("id, text")
      .eq("lesson_id", data.lessonId);
    if (!segs || segs.length === 0) return { embedded: 0 };

    const { embedText } = await import("./embeddings.server");
    let ok = 0;
    // Sequential to keep it simple and avoid rate limits
    for (const s of segs) {
      if (!s.text || s.text.length < 10) continue;
      try {
        const vec = await embedText(s.text);
        await supabase.from("segment_embeddings").upsert({
          segment_id: s.id,
          embedding: vec as unknown as string,
        });
        ok++;
      } catch {
        // continue
      }
    }
    return { embedded: ok };
  });
