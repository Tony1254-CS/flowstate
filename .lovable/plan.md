
## Goals
1. Fix the floating theme toggle overlapping the nav on every page.
2. Make light mode actually change the look (landing page currently hardcodes dark colors).
3. Rewrite the entire home page with classy, premium, effective copy — Apple / luxury-brand tone.
4. Elevate the landing UI to match the "Glass Noir" system already in `src/styles.css` (semantic tokens, no hardcoded hex).

## 1. Theme toggle placement (root)
- Remove the `fixed right-4 top-4` toggle from `src/routes/__root.tsx` — it overlaps every page's nav.
- Mount the `ThemeToggle` **inside** each page's own top bar so it sits next to nav items instead of floating on top:
  - Landing `NavBar` (right side, before the CTA button).
  - Authenticated top bars in `src/routes/_authenticated.tsx` (teacher + student shells) — same right-aligned position.
  - `src/routes/auth.tsx` header.
- Result: no overlap, toggle always visible, respects layout.

## 2. Real light mode on the landing page
Root cause: `src/routes/index.tsx` hardcodes `bg-[#05070b] text-white`, `text-white/70`, `border-white/10`, custom hex gradients — none respond to `.light`.

Fix by rewriting the landing to use semantic tokens already defined in `styles.css`:
- Container: `bg-background text-foreground`, hero backdrop via `.bg-hero` utility (already themed for both modes).
- Cards/panels: `.glass` / `.glass-strong` utilities (already themed both modes).
- Borders: `border-border`.
- Muted copy: `text-muted-foreground`.
- Accent: `text-primary`, `bg-primary text-primary-foreground`, `text-gradient-cyan`.
- Replace hardcoded `#22d3ee`/`#6366f1`/`#a855f7` orb gradients with `color-mix(in oklab, var(--cyan) ...)` / `var(--state-*)` so orbs soften in light mode.
- Particle mesh: read a CSS var (`--cyan`) via `getComputedStyle` so lines/dots recolor per theme; drop opacity in light mode.
- Noise overlay: use `mix-blend-multiply` with lower opacity in light, `mix-blend-overlay` in dark.

## 3. Landing page content rewrite (premium, Apple-tone)
Replace slam-poster copy with restrained, confident, benefit-first messaging. New structure:

**Nav** — `FlowState` wordmark · `Product` · `For Teachers` · `For Students` · `Research` · theme toggle · `Sign in` pill.

**Hero**
- Eyebrow: `Cognitive Flow Engine`
- Headline (Sora, tight): `Attention, understood.`
- Sub-headline: `FlowState is a real-time learning surface that senses focus, confusion and cognitive load — then adapts the lesson, the tutor, and the teacher's view accordingly.`
- Primary CTA: `Enter FlowState →` · Secondary: `Watch the 60-second tour`
- Trust row (small caps, muted): `Built for classrooms · On-device sensing · Zero frames leave the browser`

**Signal band** (replaces stat quad) — four monospaced metrics on a hairline glass strip:
`4 Hz sensing` · `4 cognitive states` · `0 frames uploaded` · `n ≥ 3 aggregation floor`

**"Live" preview** — keep the mock browser demo, restyle in glass, rewrite captions:
- Focused → `Deepening the material.`
- Confused → `Rephrasing in plain language.`
- Overloaded → `Reducing density. Offering a pause.`
- Stressed → `Slowing the pace. Suggesting a breath.`

**Bento — "The system"**
- `On-device sensing` — Webcam expression, gaze and head-pose sampled four times a second, entirely in the browser.
- `Adaptive tutor` — A RAG-grounded assistant that expands or simplifies with your state.
- `Confusion heatmaps` — The exact paragraph, or the exact fifteen seconds of video, where a class loses focus.
- `Spaced review, automatic` — Every moment of friction becomes tomorrow's review card.
- `Verified enrollment` — Transaction-matched classroom access. One ID, one seat.
- `Private by construction` — Only the derived state is stored. Aggregates require at least three students.

**How it works** — four steps in a horizontal glass rail: `Sense · Interpret · Adapt · Review`. One sentence each.

**Split — Teachers / Students**
- *For teachers*: `See the room think.` Live cognitive board, per-student progress, skip and re-watch analytics, revenue-verified rosters.
- *For students*: `A tutor that notices.` Adaptive pacing, plain-language rephrasing on demand, a review pack built from your actual struggles.

**Closing**
- Line: `Learning that senses you back.`
- CTA row: `Enter FlowState` · `Read the research paper`
- Footer: wordmark, small print, copyright, links to Documentation, Privacy, Contact.

## 4. Visual polish
- Typography: Sora display for H1/H2 (already loaded), Manrope body. Tight tracking on headings (`-0.02em`), generous body leading.
- All surfaces use `.glass` / `.glass-strong` with the specular hover shimmer.
- Buttons: primary uses `bg-primary text-primary-foreground` with `ring-glow`; secondary is `.glass` with `border-border`.
- Replace all remaining `text-white*`, `bg-white/*`, `border-white/*` in `index.tsx` with semantic-token equivalents.
- Add subtle `animate-fade-up` on section reveals (already defined).
- Ensure light mode passes contrast on hero, bento, and demo strip via Playwright screenshots after build.

## Technical section
Files touched:
- `src/routes/__root.tsx` — remove floating `<ThemeToggle />` block.
- `src/routes/index.tsx` — full rewrite of copy + swap to semantic tokens; keep component structure (NavBar, Hero, LiveDemoStrip, FeatureBento, HowItWorks, HeatmapPreview, RolesSplit, FooterCTA); add `ThemeToggle` into `NavBar`.
- `src/routes/auth.tsx` — mount `ThemeToggle` in its header.
- `src/routes/_authenticated.tsx` — mount `ThemeToggle` in the top bar next to nav.
- No database, no server function, no business-logic changes.

Verification: build, then Playwright screenshot `/` in both `.dark` and `.light` at 1440×900 and 390×844 to confirm no overlap, working light mode, and premium feel.
