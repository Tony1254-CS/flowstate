import { AnimatePresence, motion } from "framer-motion";
import { X, ExternalLink } from "lucide-react";
import type { VideoResource } from "@/lib/resources";

export function VideoModal({ video, onClose }: { video: VideoResource | null; onClose: () => void }) {
  return (
    <AnimatePresence>
      {video && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 px-4 backdrop-blur-xl"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 20, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 10, opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="glass-strong relative w-full max-w-3xl overflow-hidden rounded-3xl p-3"
          >
            <button
              onClick={onClose}
              className="absolute right-4 top-4 z-10 rounded-full border border-white/10 bg-background/60 p-2 text-foreground/80 backdrop-blur transition hover:bg-background/80"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black">
              <iframe
                key={video.embed}
                src={`${video.embed}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
                title={video.title}
                frameBorder={0}
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                className="h-full w-full"
              />
            </div>
            <div className="flex items-start justify-between gap-3 px-3 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{video.title}</p>
                <p className="text-[11px] text-muted-foreground">
                  {video.channel} · {video.duration} · {video.why}
                </p>
              </div>
              <a
                href={video.url}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground transition hover:text-foreground"
                title="Open on YouTube if it doesn't play here"
              >
                YouTube <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
