import { AnimatePresence, motion } from "framer-motion";

export function BreathingOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6 }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background/70 backdrop-blur-2xl"
        >
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_color-mix(in_oklab,_var(--state-stressed)_25%,_transparent),_transparent_60%)]" />
          <div className="relative flex flex-col items-center gap-10">
            <p className="text-[11px] uppercase tracking-[0.32em] text-muted-foreground">Recovery sequence</p>
            <div className="relative flex h-72 w-72 items-center justify-center">
              <motion.div
                className="absolute inset-0 rounded-full"
                style={{ background: "radial-gradient(circle, color-mix(in oklab, var(--state-stressed) 50%, transparent), transparent 70%)" }}
                animate={{ scale: [1, 1.4, 1] }}
                transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
              />
              <motion.div
                className="absolute h-44 w-44 rounded-full border border-border"
                animate={{ scale: [1, 1.35, 1] }}
                transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
              />
              <motion.div
                className="h-32 w-32 rounded-full"
                style={{ background: "var(--gradient-cyan)", boxShadow: "0 0 80px color-mix(in oklab, var(--cyan) 40%, transparent)" }}
                animate={{ scale: [1, 1.25, 1] }}
                transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
              />
              <motion.p
                className="absolute font-medium text-background"
                animate={{ opacity: [1, 0.6, 1] }}
                transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
              >
                Inhale · Hold · Exhale
              </motion.p>
            </div>
            <p className="max-w-md text-center text-sm text-muted-foreground">
              Elevated arousal detected. Match your breath to the rhythm. The session will resume when you're ready.
            </p>
            <button
              onClick={onClose}
              className="rounded-full border border-border bg-foreground/5 px-6 py-2 text-sm font-medium text-foreground/90 backdrop-blur transition hover:bg-foreground/10"
            >
              Resume session
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
