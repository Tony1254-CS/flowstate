import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { WifiOff, X } from "lucide-react";
import { useOnlineStatus } from "@/lib/use-online-status";

/**
 * Tiny global banner that appears whenever the browser reports it's offline.
 * Auto-hides when connectivity returns. Dismissable for the current session.
 */
export function OfflineBanner() {
  const online = useOnlineStatus();
  const [dismissed, setDismissed] = useState(false);

  // Re-show the banner on every fresh disconnect.
  useEffect(() => {
    if (!online) setDismissed(false);
  }, [online]);

  const visible = !online && !dismissed;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -40, opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-3"
          role="status"
          aria-live="polite"
        >
          <div className="glass-strong flex items-center gap-3 rounded-full border border-amber-300/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-100 shadow-lg">
            <WifiOff className="h-3.5 w-3.5" />
            <span>
              You're offline. Sensing keeps working — AI replies will resume when you reconnect.
            </span>
            <button
              onClick={() => setDismissed(true)}
              className="rounded-full p-1 text-amber-100/70 transition hover:bg-foreground/10 hover:text-amber-50"
              aria-label="Dismiss"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
