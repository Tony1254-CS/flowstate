// Server-only embedding helper — never import from client-reachable files at module scope.
import { geminiEmbed } from "./gemini.server";

export async function embedText(text: string): Promise<number[]> {
  // 1536 dims to match public.segment_embeddings.embedding vector(1536)
  return geminiEmbed(text, 1536);
}
