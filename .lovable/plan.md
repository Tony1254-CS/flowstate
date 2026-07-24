# Premium Glass Redesign — Full App

Anchor the visual language on **Glass Noir** (graphite + electric cyan) with a matching **light mode**, **Sora + Manrope** typography, and **balanced Apple-like glassmorphism** across every screen from landing → auth → teacher → student.

## Design system (foundation)

**Tokens (`src/styles.css`)**
- Add light-mode token set alongside existing dark tokens; scope dark under `.dark` and keep dark as default.
  - Dark: bg `#0c1418`, surface `#1a2530`, text `#e8f4f8`, accent cyan `#5cbdb9`.
  - Light: bg `#f4f7f9`, surface `#ffffff`, text `#0c1418`, accent cyan `#2e8a86`.
- New semantic tokens: `--surface-1/2/3`, `--glass-tint`, `--glass-highlight`, `--glass-shadow`, `--stroke-hairline`, `--stroke-strong`, `--elevation-1/2/3`, `--accent-soft`.
- Typography: load **Sora** (600/700) + **Manrope** (400/500/600) via `<link>` in `__root.tsx`; set `--font-display: Sora`, `--font-sans: Manrope`. Tighten tracking on display, enable `cv11 ss01 ss03`.
- Radii: bump base to `1rem`; add `--radius-pill`.
- Motion: standardized easing tokens `--ease-out-expo`, `--ease-spring`; durations `--dur-fast/base/slow`.

**Glass utilities (rebuilt)**
- `.glass` — frosted panel: `backdrop-filter: blur(24px) saturate(180%)`, 1px hairline top-highlight, subtle inner shadow, tinted by `--glass-tint`.
- `.glass-strong` — modal/nav weight (blur 36px, higher opacity).
- `.glass-inset` — recessed inputs.
- `.glass-card` — layered card with gradient border via `mask-composite`.
- `.specular` — thin diagonal highlight overlay (Vision Pro sheen).
- `.noise-fine` — 2% grain for depth.
- All use standard `backdrop-filter` only (no `-webkit-` duplicate — build strips it).

**Theme toggle**
- New `src/lib/theme.tsx`: `ThemeProvider` with `light | dark | system`, persisted in `localStorage`, applies `.dark` on `<html>`, respects `prefers-color-scheme`.
- New `src/components/ThemeToggle.tsx`: pill segmented control (Sun / Monitor / Moon) using shadcn primitives; mounted in header + sidebar.
- Wired in `__root.tsx` above `SessionProvider`.

**Primitives to restyle (shadcn)**
- Button: new `glass`, `glass-primary`, `ghost-glass` variants with specular hover.
- Card, Dialog, Popover, DropdownMenu, Sheet, Tooltip, Tabs, Input, Textarea, Select, Badge, Progress, Separator — all switched to glass surfaces + hairline borders + new radii.
- Focus rings: 2px `--accent` with 4px soft halo.

## App shell

- New `src/components/AppShell.tsx`: unified layout for authenticated routes with a **glass sidebar** (icon rail that expands), **glass top bar** (breadcrumb + theme toggle + user menu), soft aurora background (`--gradient-hero` refined), and `bg-grid` mask.
- Sidebar: role-aware nav (teacher vs student), active state = filled glass pill with cyan glow.
- Command menu (`⌘K`) shell added to top bar (visual only if not wired yet).

## Screens (retouched to the new system)

**Public**
- `routes/index.tsx` (landing): hero with aurora + specular hero card, glass feature tiles, refined CTA buttons, updated typography scale.
- `routes/auth.tsx`: centered glass card on aurora bg, segmented Sign in / Sign up, role picker as glass tiles (only in signup — unchanged logic).

**Teacher**
- `teacher/index.tsx` (Command Center): glass stat cards, refined course list with hover lift, empty state illustration in glass frame.
- `teacher/courses.$courseId.tsx`: tabbed glass workspace, lesson list as glass rows with drag affordance, upload modal restyled.
- `teacher/live.$courseId.tsx`: dark-first live board with glass student tiles, real-time heat pills, skip badges refined.
- `teacher/students.$courseId.$studentId.tsx`: two-column glass layout, weak-segment chips, notes editor as glass textarea.

**Student**
- `learn/index.tsx`: glass classroom cards, join-by-code input as inset glass.
- `learn/classrooms.$courseId.tsx`: glass lesson grid, progress rings.
- `learn/lessons.$lessonId.tsx`: player frame in glass with specular sheen, sensing panel + video controls as unified glass bar, "paused — we couldn't see you" toast restyled.
- `learn/review.tsx`: review deck as stacked glass cards with soft flip.
- `learn/onboarding.tsx`: only if reached — glass step cards.

**Shared components restyled**
- `FlowStreak`, `WebcamModule`, `AIChatPanel`, `AIExplainPanel`, `AdaptiveLearningPanel`, `AnalyticsSidebar`, `BreathingOverlay`, `LearningCustomizer`, `LessonUploadModal`, `NeuralBackground`, `PerformanceHealthPanel`, `SessionSummaryModal`, `SuggestionBanner`, `TopicTuner`, `VideoModal`, `PrivacyControls`, `OfflineBanner`.

## Motion

- Framer Motion presets in `src/lib/motion.ts`: `fadeUp`, `springIn`, `glassEnter`, staggered lists.
- Route transitions: 200ms fade + 8px rise on `Outlet`.
- Hover: 1.5% scale + specular sweep on interactive glass.
- Respect `prefers-reduced-motion` (disable transforms, keep opacity).

## Light-mode specifics

- Glass tint switches from cold graphite to warm white with 60% opacity.
- Aurora background lightens to subtle cyan/mint wash.
- Cyan accent darkens to `#2e8a86` for AA contrast on white.
- Grid overlay opacity reduced from 4% to 3%.
- All state colors (focused/confused/overloaded/stressed) get light-mode variants with same hue, lowered lightness for contrast.

## Technical

- No changes to business logic, RLS, server functions, routing structure, or data flow.
- Only design tokens, CSS utilities, shadcn variants, new shell/toggle components, and JSX className changes.
- Add `@fontsource-variable/sora` + `@fontsource-variable/manrope` OR load via `<link>` in `__root.tsx` (chosen: `<link>` for zero-install and PWA cache friendliness).
- Verify: build, then Playwright screenshot pass on landing / auth / teacher dashboard / student lesson in both themes; visual review of glass fidelity at 1x and 2x DPR.

## Out of scope

- Feature changes, new pages, database migrations, copy rewrites beyond micro-labels.

