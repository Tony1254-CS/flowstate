import { useCallback, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Upload, Sparkles, FileText, X, Loader2, Send, RefreshCw } from "lucide-react";
import ReactMarkdown from "react-markdown";
import type { CognitiveState } from "@/lib/cognitive";
import { STATE_META } from "@/lib/cognitive";
import type { Mode } from "@/components/AdaptiveLearningPanel";

interface Props {
  state: CognitiveState;
  mode: Mode;
  prefs?: {
    topic?: string;
    goal?: string;
    tone?: "gentle" | "neutral" | "rigorous";
    autoAdapt?: boolean;
  };
}

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

async function readFileAsText(file: File): Promise<string> {
  // Plain text-ish files we can read directly
  if (
    file.type.startsWith("text/") ||
    /\.(txt|md|markdown|csv|json|js|ts|tsx|jsx|py|html|css|xml|log)$/i.test(file.name)
  ) {
    return await file.text();
  }
  // PDF: minimal client-side text extraction (best-effort, no library)
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    const buf = await file.arrayBuffer();
    const txt = new TextDecoder("latin1").decode(buf);
    // Extract printable strings between parentheses (rough but works for many PDFs)
    const matches = txt.match(/\(([^)\\]{2,})\)/g) ?? [];
    const cleaned = matches
      .map((m) => m.slice(1, -1).replace(/\\[rn]/g, " "))
      .filter((s) => /[A-Za-z]{3,}/.test(s))
      .join(" ");
    return cleaned.slice(0, 12000) || `[PDF: ${file.name} — text extraction limited; please paste key passages.]`;
  }
  return `[Binary file: ${file.name} (${file.type || "unknown"}). Please paste the text you want explained.]`;
}

export function AIExplainPanel({ state, mode, prefs }: Props) {
  const [content, setContent] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [output, setOutput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const onFile = useCallback(async (file: File) => {
    setError(null);
    if (file.size > 6 * 1024 * 1024) {
      setError("File too large (max 6MB).");
      return;
    }
    setFileName(file.name);
    const txt = await readFileAsText(file);
    setContent(txt);
  }, []);

  const explain = useCallback(async () => {
    const hasPrefs = !!(prefs?.topic?.trim() || prefs?.goal?.trim());
    if (!content.trim() && !question.trim() && !hasPrefs) {
      setError("Upload a file, paste content, or set a topic in 'Modify learning' first.");
      return;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError("You're offline — reconnect to generate an explanation. Your inputs are kept here for when you're back.");
      return;
    }
    setError(null);
    setOutput("");
    setLoading(true);
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/explain`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${SUPABASE_KEY}`,
        },
        body: JSON.stringify({ content, state, question, mode, prefs }),
        signal: ctrl.signal,
      });

      if (!resp.ok || !resp.body) {
        if (resp.status === 429) throw new Error("Too many requests — please wait a moment.");
        if (resp.status === 402) throw new Error("AI credits exhausted — top up in workspace settings.");
        throw new Error("AI service unavailable.");
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let done = false;
      while (!done) {
        const { done: d, value } = await reader.read();
        if (d) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) !== -1) {
          let line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (!line.startsWith("data: ")) continue;
          const json = line.slice(6).trim();
          if (json === "[DONE]") {
            done = true;
            break;
          }
          try {
            const parsed = JSON.parse(json);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) setOutput((o) => o + delta);
          } catch {
            buffer = line + "\n" + buffer;
            break;
          }
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setError((e as Error).message ?? "Something went wrong.");
      }
    } finally {
      setLoading(false);
    }
  }, [content, state, question, mode, prefs]);

  const meta = STATE_META[state];

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="glass-strong relative overflow-hidden rounded-3xl p-6 md:p-8"
    >
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,_color-mix(in_oklab,_var(--cyan)_14%,_transparent),_transparent_60%)]" />

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-cyan" />
          <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">
            AI Tutor · adapts to your state
          </p>
        </div>
        <div
          className="rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-[0.18em]"
          style={{
            borderColor: `color-mix(in oklab, ${meta.color} 50%, transparent)`,
            color: meta.color,
            background: `color-mix(in oklab, ${meta.color} 12%, transparent)`,
          }}
        >
          {meta.emoji} {meta.label}
        </div>
      </div>

      <h3 className="mt-3 text-2xl font-semibold tracking-tight md:text-3xl">
        Upload anything. <span className="text-gradient-cyan">I'll explain it your way.</span>
      </h3>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
        Drop a PDF, lecture notes, or paste text. The built-in AI reads your facial state and adapts the
        explanation — simpler when you're confused, denser when you're focused, gentler when you're stressed.
      </p>

      {/* Upload zone */}
      <div className="mt-5 grid gap-3 md:grid-cols-[1fr_auto]">
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) onFile(f);
          }}
          className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-border bg-foreground/5 p-4 transition hover:border-cyan/40 hover:bg-cyan/[0.04]"
        >
          {fileName ? (
            <div className="flex min-w-0 items-center gap-3">
              <FileText className="h-5 w-5 shrink-0 text-cyan" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{fileName}</p>
                <p className="text-[11px] text-muted-foreground">{content.length.toLocaleString()} chars loaded</p>
              </div>
              <button
                onClick={() => {
                  setFileName(null);
                  setContent("");
                }}
                className="ml-2 rounded-full p-1 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                aria-label="Remove file"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan/10 text-cyan">
                <Upload className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-medium">Drop a file or click to upload</p>
                <p className="text-[11px] text-muted-foreground">PDF · TXT · MD · code · up to 6MB</p>
              </div>
            </div>
          )}
          <button
            onClick={() => inputRef.current?.click()}
            className="rounded-full border border-border bg-foreground/5 px-3 py-1.5 text-[11px] font-medium text-foreground/90 transition hover:bg-foreground/10"
          >
            Browse
          </button>
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            accept=".pdf,.txt,.md,.markdown,.csv,.json,.js,.ts,.tsx,.jsx,.py,.html,.css,.xml,.log,text/*,application/pdf"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      {/* Paste fallback */}
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="…or paste any text, code, or notes here."
        rows={3}
        className="mt-3 w-full resize-y rounded-2xl border border-border bg-foreground/5 p-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-cyan/50 focus:outline-none"
      />

      {/* Question + run */}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !loading) explain();
            }}
            placeholder="Ask a specific question (optional) — e.g. 'explain section 3' or 'what's the key idea?'"
            className="w-full rounded-2xl border border-border bg-foreground/5 px-4 py-3 pr-10 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-cyan/50 focus:outline-none"
          />
        </div>
        <button
          onClick={explain}
          disabled={loading}
          className="group inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan to-[oklch(0.78_0.16_220)] px-5 py-3 text-sm font-medium text-background ring-glow transition hover:scale-[1.01] disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Thinking…
            </>
          ) : (
            <>
              <Send className="h-3.5 w-3.5" />
              Explain
            </>
          )}
        </button>
      </div>

      {error && (
        <p className="mt-3 rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-200">{error}</p>
      )}

      {/* Output */}
      <AnimatePresence>
        {(output || loading) && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-5 rounded-2xl border border-border bg-foreground/5 p-5"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan animate-glow-pulse" />
                <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
                  AI · adapted for {meta.label.toLowerCase()} state · {mode === "five" ? "5-year-old" : mode} level
                </p>
              </div>
              {!loading && output && (
                <button
                  onClick={explain}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-foreground/5 px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground transition hover:text-foreground"
                >
                  <RefreshCw className="h-3 w-3" /> Regenerate
                </button>
              )}
            </div>
            <div className="prose prose-invert prose-sm max-w-none prose-headings:text-foreground prose-p:text-foreground/85 prose-code:text-cyan prose-pre:bg-foreground/10 prose-pre:border prose-pre:border-border prose-strong:text-foreground">
              {output ? (
                <ReactMarkdown>{output}</ReactMarkdown>
              ) : (
                <p className="text-sm text-muted-foreground">Generating an explanation tuned to your current state…</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}
