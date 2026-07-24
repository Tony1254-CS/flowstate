## What's actually wrong (from your screenshots)

**Light mode is broken, not just ugly.**
- Learner dashboard: "FlowState is tracking your focus…", "35% complete", "New review items appear…", "THIS WEEK", stat labels (FOCUS/MINUTES/SESSIONS), "1 DAY STREAK", "Search your teacher…" — all rendering as **near-white text on white**. Reason: components still use `text-white/70`, `text-white/60`, `text-white/40` hardcoded classes that don't flip with theme. Also the streak pill uses a translucent white background with white text.
- Landing hero (dark): the whole viewport above the fold is empty black with a floating headline. No visual anchor, no product surface, no motion — reads as a placeholder, not a premium hero.
- Bento cards (previous screenshot): title glued to the bottom, top 70% empty dark rectangle. Zero information density, zero visual identity.

**Root cause is systemic**, not one page: dozens of `text-white*`, `bg-white/*`, `border-white/*`, and hardcoded hex classes across dashboards, lesson player, teacher pages, modals — none of them respond to `.light`. Light mode was declared but never actually wired through the app.

## Fix plan

### 1. Kill every hardcoded color across the app (real light-mode wiring)

Sweep `src/routes/**` and `src/components/**` for:
- `text-white`, `text-white/NN`, `text-black*`
- `bg-white`, `bg-white/NN`, `bg-black/NN`
- `border-white/NN`, `border-black/NN`
- Hardcoded hex in `className` and inline `style` (`#0…`, `#f…`, `rgba(255,255,255…)`)

Replace with semantic tokens:
- Body copy → `text-foreground`
- Secondary copy → `text-muted-foreground`
- Tertiary/hint → `text-muted-foreground/70`
- Surfaces → `.glass` / `.glass-strong` / `bg-card`
- Borders → `border-border`
- Dividers → `border-border/60`

Files to sweep (all touched):
- `src/routes/_authenticated/learn/index.tsx` (the broken learner dashboard in the screenshot)
- `src/routes/_authenticated/learn/classrooms.$courseId.tsx`
- `src/routes/_authenticated/learn/lessons.$lessonId.tsx`
- `src/routes/_authenticated/learn/review.tsx`
- `src/routes/_authenticated/teacher/index.tsx`
- `src/routes/_authenticated/teacher/courses.$courseId.tsx`
- `src/routes/_authenticated/teacher/live.$courseId.tsx`
- `src/routes/_authenticated/teacher/students.$courseId.$studentId.tsx`
- `src/routes/_authenticated.tsx`, `src/routes/auth.tsx`, `src/routes/app.tsx`, `src/routes/stats.tsx`
- `src/routes/index.tsx`
- All feature components: `AIChatPanel`, `AIExplainPanel`, `AdaptiveLearningPanel`, `AnalyticsSidebar`, `BreathingOverlay`, `FlowStreak`, `LearningCustomizer`, `LessonUploadModal`, `NeuralBackground`, `OfflineBanner`, `PerformanceHealthPanel`, `PrivacyControls`, `SessionSummaryModal`, `SuggestionBanner`, `TopicTuner`, `VideoModal`, `WebcamModule`.

Streak pill specifically (`FlowStreak`) — rebuild with `bg-[color-mix(in_oklab,var(--state-overloaded)_18%,transparent)] text-foreground border border-border` so the flame chip is legible in both themes.

### 2. Rebuild the light theme so it feels designed (not bleached)

Rework `.light` tokens in `src/styles.css`:
- **Background bands**: base `oklch(0.985 0.004 220)`, sections alternate with `oklch(0.965 0.006 220)` for rhythm.
- **Primary**: deepen to `oklch(0.5 0.13 200)` (deep teal, Apple-cyan) so CTAs read premium on white instead of washed mid-cyan.
- **Foreground**: `oklch(0.16 0.015 235)` (near-black, warm), **muted-foreground** at `oklch(0.42 0.02 235)` — passes AA on white.
- **Border**: bump to `oklch(0.18 0.02 235 / 14%)` so card edges exist.
- **Glass in light** = crisp white recipe, no blur trick:
  `background: oklch(0.995 0.003 220); border: 1px solid oklch(0.18 0.02 235 / 10%); box-shadow: 0 1px 0 oklch(1 0 0) inset, 0 12px 32px -18px oklch(0.2 0.05 235 / 22%), 0 2px 6px -3px oklch(0.2 0.05 235 / 10%);` — the Apple/Vision Pro light card.
- **glass-strong light**: same recipe, deeper shadow, drop backdrop blur (blur on white = gray dust).
- **Hero orbs**: swap saturated cyan/purple radials for soft warm pastel washes (cyan 8%, blush 6%, sage 6%) — morning light on paper, not neon smudges.
- **bg-grid**: 12% opacity in light, tinted with `--foreground` at 5%.
- **Noise**: `mix-blend-multiply` at 3% opacity in light.
- **Shadow-glow**: reduce spread/opacity ~40% in light (dark's aura becomes a stain on white).
- **State colors**: −10% chroma / −15% lightness for light so dots stay legible.
- **Cyan text gradient**: in light, blend toward the deeper primary — no more fade-out headings.

### 3. Make the landing hero not empty

- Add a live **cognitive-state ring** floating right of the headline: concentric rings pulsing at the current state color, small glyph in the center, monospaced label ("FOCUSED · 4 Hz") — proves the product in one glance.
- Behind the headline: an animated **hairline waveform** running edge-to-edge, subtle, that reacts to the ring's state color.
- Above the headline: monospaced live-feed strip (`SENSING · GAZE ↓12° · LOAD 0.42 · STATE FOCUSED`) that ticks numbers every 400ms — like a Bloomberg terminal or Apple sensor readout.
- CTA row unchanged in position but restyled: primary is now a glass-clad pill with an inset cyan gradient bar, secondary is hairline glass with a play glyph.
- Bottom-of-hero: 5-logo trust strip with muted wordmarks ("Built for classrooms · Peer-reviewed methodology · SOC-friendly · Zero frames uploaded · n ≥ 3 aggregation").

### 4. Rebuild every card with a real signature visual

Every bento tile and "how it works" step gets four layers: **signature viz (top ~60%) → monospaced eyebrow → title → one-sentence caption**. No more empty tops.

Custom SVG/CSS compositions per tile using semantic tokens (no icon libraries):
- *On-device sensing* — face-silhouette wireframe with a 4Hz pulse ring.
- *Adaptive tutor* — two stacked chat bubbles morphing from dense text bars to sparse.
- *Confusion heatmaps* — mini live heatmap strip (reuse HEATMAP_CELLS logic).
- *Spaced review* — three stacked review cards, one glowing, subtle rotation.
- *Verified enrollment* — receipt/ID chip with a check seal.
- *Private by construction* — layered shield + "n ≥ 3" chip.
- Steps 01–04 — numbered glyph + per-step micro-viz (waveform, decision tree, adapt slider, spaced-review timeline).

Grid: equalize tile heights (drop the `row-span-2` sensing exception). Hover: existing specular sweep + tinted border fade-in. Lift 2px max.

### 5. Rebuild the learner dashboard cards (the one in your screenshot)

`src/routes/_authenticated/learn/index.tsx`:
- **Continue learning** card: real course-artwork block on top (gradient-tinted per course), progress ring instead of a flat bar, "Resume" as a glass pill CTA — not a hover text link.
- **This week** panel: three stat blocks with monospaced numerals, hairline dividers, and a real 7-column bar sparkline underneath (colored by daily focus score). Kill the current bare underscores.
- **Review queue** card: when empty, show a checkmark medallion + primary CTA "Browse review history"; when populated, show a stack preview of the next 3 cards.
- **Join classroom** card: search-first affordance — full-width search input at the top, "Join classroom →" is the primary CTA in the same card, no separate empty state.
- **Your classrooms** grid: real course cards with cover, teacher name, next-lesson chip, progress ring.
- Header: "Welcome back, {name}" gets a subtle live streak indicator inline (small flame + count) and the flame pill is redesigned to be legible in both themes.

### 6. Micro-polish

- Sora display 600 weight on hero; tracking `-0.03em` at ≥lg.
- Standardize section rhythm to `py-24 sm:py-32`.
- All CTAs share one shape: 44px rounded-full, primary = cyan-glow, secondary = hairline glass.
- Fix nav pill inner highlight in both themes.

## Technical section

Files touched:
- `src/styles.css` — rework the entire `.light` block, adjust `.glass`/`.glass-strong` recipes with real `.light` overrides, tune `.bg-grid`/`.noise` per theme, add `.bg-section-alt`.
- `src/routes/index.tsx` — new hero (live cognitive ring + waveform + sensor readout), rebuilt `SignalBand`, `LivePreview`, `FeatureBento`, `HowItWorks`, `HeatmapPreview`, `RolesSplit`, `FooterCTA` with signature visuals per tile.
- `src/routes/_authenticated/learn/index.tsx` — rebuilt learner dashboard per section 5.
- `src/components/FlowStreak.tsx` — legible pill in both themes.
- Global sweep across all files listed in section 1 to replace hardcoded whites/blacks/hex with semantic tokens.

No database, no server function, no auth or routing changes. Pure UI/theming.

Verification: build, then Playwright screenshots of `/`, `/auth`, `/learn`, `/teacher`, `/learn/lessons/:id`, `/learn/review` at 1440×900 and 390×844 in both `.dark` and `.light`. Confirm zero invisible text, cards carry real visuals in the top half, and light mode reads as a designed light system.
