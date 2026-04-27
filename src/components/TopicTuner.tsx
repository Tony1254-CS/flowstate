import { Sliders, X } from "lucide-react";
import { useState } from "react";
import { TOPIC_META, type Topic } from "@/lib/resources";

interface Props {
  selected: Topic[];
  onChange: (next: Topic[]) => void;
}

const ALL_TOPICS = Object.keys(TOPIC_META) as Topic[];

/**
 * "Tune my recommendations" — lets the user pick learning goals/topics so
 * only matching videos show up in the recommendation list.
 */
export function TopicTuner({ selected, onChange }: Props) {
  const [open, setOpen] = useState(false);

  const toggle = (t: Topic) => {
    onChange(selected.includes(t) ? selected.filter((x) => x !== t) : [...selected, t]);
  };

  const clear = () => onChange([]);

  return (
    <div className="glass relative rounded-2xl p-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <div className="flex items-center gap-2">
          <Sliders className="h-3.5 w-3.5 text-cyan" />
          <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
            Tune my recommendations
          </p>
        </div>
        <div className="flex items-center gap-2">
          {selected.length > 0 ? (
            <span className="rounded-full border border-cyan/40 bg-cyan/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] text-cyan">
              {selected.length} topic{selected.length === 1 ? "" : "s"}
            </span>
          ) : (
            <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              All topics
            </span>
          )}
          <span className="text-muted-foreground">{open ? "▾" : "▸"}</span>
        </div>
      </button>

      {open && (
        <div className="mt-3 space-y-3">
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Pick your learning goals. Only videos matching at least one tag will be recommended.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {ALL_TOPICS.map((t) => {
              const meta = TOPIC_META[t];
              const on = selected.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggle(t)}
                  title={meta.description}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition ${
                    on
                      ? "border-cyan/60 bg-cyan/15 text-cyan"
                      : "border-white/10 bg-white/[0.03] text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span aria-hidden>{meta.emoji}</span>
                  {meta.label}
                </button>
              );
            })}
          </div>
          {selected.length > 0 && (
            <button
              type="button"
              onClick={clear}
              className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground transition hover:text-foreground"
            >
              <X className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}
