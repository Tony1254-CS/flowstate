import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MessageCircle, Send, Loader2, Trash2, Sparkles } from "lucide-react";
import ReactMarkdown from "react-markdown";
import type { CognitiveState } from "@/lib/cognitive";
import { STATE_META } from "@/lib/cognitive";
import type { Mode } from "@/components/AdaptiveLearningPanel";

interface Props {
  /** Stable (dwelled) state — used so the AI doesn't flip mid-reply. */
  state: CognitiveState;
  /** Live state — shown as a small live chip so the user sees the sensor is alive. */
  liveState: CognitiveState;
  mode: Mode;
  prefs?: {
    topic?: string;
    goal?: string;
    tone?: "gentle" | "neutral" | "rigorous";
    autoAdapt?: boolean;
  };
}

type Msg = { role: "user" | "assistant"; content: string };

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
const STORAGE_KEY = "flowstate.chat.v1";

export function AIChatPanel({ state, liveState, mode, prefs }: Props) {
  const [messages, setMessages] = useState<Msg[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as Msg[];
    } catch { /* ignore */ }
    return [];
  });
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  // Persist + auto-scroll.
  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30))); } catch { /* ignore */ }
    scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const send = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError("You're offline — your message will need a connection to send. Check the banner up top.");
      return;
    }
    setError(null);
    const userMsg: Msg = { role: "user", content: trimmed };
    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, { role: "assistant", content: "" }]);
    setInput("");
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
        body: JSON.stringify({
          kind: "chat",
          state,            // dwelled (stable) state
          mode,
          prefs,
          question: trimmed,
          history: messages, // prior turns (stable view)
        }),
        signal: ctrl.signal,
      });

      if (!resp.ok || !resp.body) {
        if (resp.status === 429) throw new Error("Too many requests — wait a moment.");
        if (resp.status === 402) throw new Error("AI credits exhausted — top up in workspace settings.");
        throw new Error("AI service unavailable.");
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let acc = "";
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
          if (json === "[DONE]") { done = true; break; }
          try {
            const parsed = JSON.parse(json);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              acc += delta;
              setMessages((m) => {
                const copy = m.slice();
                copy[copy.length - 1] = { role: "assistant", content: acc };
                return copy;
              });
            }
          } catch {
            buffer = line + "\n" + buffer;
            break;
          }
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setError((e as Error).message ?? "Something went wrong.");
        setMessages((m) => m.slice(0, -1)); // drop empty assistant placeholder
      }
    } finally {
      setLoading(false);
    }
  }, [messages, loading, state, mode, prefs]);

  const stableMeta = STATE_META[state];
  const liveMeta = STATE_META[liveState];
  const adapting = state !== liveState;

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="glass-strong relative overflow-hidden rounded-3xl p-5 md:p-6"
    >
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_bottom_left,_color-mix(in_oklab,_var(--cyan)_12%,_transparent),_transparent_60%)]" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-3.5 w-3.5 text-cyan" />
          <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">
            Chat · adapts to your face
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className="rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-[0.18em]"
            style={{
              borderColor: `color-mix(in oklab, ${stableMeta.color} 50%, transparent)`,
              color: stableMeta.color,
              background: `color-mix(in oklab, ${stableMeta.color} 12%, transparent)`,
            }}
            title="Dwelled state used for the next reply"
          >
            replying as · {stableMeta.label}
          </span>
          {adapting && (
            <span
              className="hidden rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] sm:inline"
              style={{
                borderColor: `color-mix(in oklab, ${liveMeta.color} 40%, transparent)`,
                color: liveMeta.color,
              }}
              title="Live face signal — will be adopted once it stabilises"
            >
              live · {liveMeta.label}
            </span>
          )}
        </div>
      </div>

      <h3 className="mt-2 text-xl font-semibold tracking-tight md:text-2xl">
        Talk to your tutor. <span className="text-gradient-cyan">It reads your face.</span>
      </h3>

      <div
        ref={scrollerRef}
        className="mt-4 max-h-[380px] min-h-[120px] space-y-3 overflow-y-auto rounded-2xl border border-border bg-foreground/5 p-3"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-8 text-center">
            <Sparkles className="mb-2 h-5 w-5 text-cyan" />
            <p className="max-w-sm text-sm text-muted-foreground">
              Ask anything. Replies get simpler when you look confused, gentler when you're stressed,
              denser when you're focused.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {[
                "Explain recursion simply",
                "I'm stuck — help me debug",
                "Give me a 60-second summary",
              ].map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="rounded-full border border-border bg-foreground/5 px-3 py-1.5 text-[11px] text-foreground/80 transition hover:bg-foreground/10"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, i) => (
            <div
              key={i}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  m.role === "user"
                    ? "bg-cyan/15 text-foreground"
                    : "border border-border bg-foreground/5 text-foreground/90"
                }`}
              >
                {m.role === "assistant" ? (
                  <div className="prose prose-invert prose-sm max-w-none prose-p:my-1.5 prose-pre:my-2 prose-code:text-cyan prose-pre:bg-foreground/10 prose-pre:border prose-pre:border-border">
                    {m.content ? (
                      <ReactMarkdown>{m.content}</ReactMarkdown>
                    ) : (
                      <span className="inline-flex items-center gap-2 text-muted-foreground">
                        <Loader2 className="h-3 w-3 animate-spin" /> thinking…
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap">{m.content}</p>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {error && (
        <p className="mt-2 rounded-xl border border-red-400/30 bg-red-500/10 p-2.5 text-xs text-red-200">{error}</p>
      )}

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
          placeholder="Ask your AI tutor anything…"
          disabled={loading}
          className="w-full flex-1 rounded-2xl border border-border bg-foreground/5 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-cyan/50 focus:outline-none disabled:opacity-60"
        />
        <div className="flex gap-2">
          <button
            onClick={() => send(input)}
            disabled={loading || !input.trim()}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan to-[oklch(0.78_0.16_220)] px-4 py-3 text-sm font-medium text-background ring-glow transition hover:scale-[1.01] disabled:opacity-60 sm:flex-none"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Send
          </button>
          {messages.length > 0 && (
            <button
              onClick={() => { setMessages([]); abortRef.current?.abort(); }}
              className="inline-flex items-center justify-center rounded-2xl border border-border bg-foreground/5 px-3 py-3 text-muted-foreground transition hover:text-foreground"
              title="Clear chat"
              aria-label="Clear chat"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <AnimatePresence>
        {adapting && (
          <motion.p
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="mt-2 text-[11px] text-muted-foreground"
          >
            Live signal shifted to <span style={{ color: liveMeta.color }}>{liveMeta.label}</span> — your next reply will adapt once it holds for ~12s.
          </motion.p>
        )}
      </AnimatePresence>
    </motion.section>
  );
}
