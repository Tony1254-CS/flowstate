## Why the current light mode feels cheap

Looking at your screenshot and the current `.light` block in `src/styles.css`:

- The background is near-pure white (`oklch(0.985 0.004 220)`) with cards at pure `oklch(1 0 0)`. Card and background are almost the same value, so cards don't sit on the page — they float without hierarchy.
- Glass tiles disable blur in light mode (correct) but still carry dark-mode shadow language, so they read as flat rectangles with a faint drop shadow — "PowerPoint card", not "Apple surface".
- The deep-teal primary is the only saturated color on a bleached canvas, so every CTA and accent screams. That "one loud color on white" pattern is exactly what reads as amateur.
- Body copy is near-black on near-white with no warmth — the page has no material, no paper feel.
- Hairlines are at 14% which disappears against `oklch(1)` cards, so panels lose their edges.

The dark mode is doing the heavy lifting; light mode was retrofitted. We rebuild it as its own designed system, not a color-inverted dark mode.

## The direction: "Warm Paper"

Editorial, Linear/Vercel/Rauno-adjacent. Off-white warm canvas, layered card tones so hierarchy comes from *value*, not from shadows. Muted accent chroma. Real hairlines. Subtle grain. One accent color, used sparingly.

### 1. New `.light` tokens (`src/styles.css`)

- **Canvas**: `--background: oklch(0.975 0.006 85)` — warm off-white (paper, not printer paper).
- **Section alt band**: introduce `--background-alt: oklch(0.955 0.008 85)` for alternating sections so the page has rhythm.
- **Card**: `--card: oklch(0.992 0.004 85)` — barely lighter than canvas so cards *lift* by value, not shadow.
- **Card elevated** (new `--card-elevated: oklch(1 0 0)`) for the top-of-stack surface only (modals, primary hero card).
- **Foreground**: `oklch(0.22 0.02 260)` — deep ink with a cool bias against warm paper (real contrast, not black).
- **Muted foreground**: `oklch(0.48 0.015 260)` — legible secondary, no more invisible labels.
- **Border**: `oklch(0.22 0.02 260 / 10%)` at base, `/16%` for emphasis — real hairlines that survive on white cards.
- **Primary**: pull chroma down — `oklch(0.48 0.09 200)` (muted deep teal, not neon). Use it as *ink*, not as glow.
- **Accent tokens** re-tuned: state colors at ~0.55 lightness and reduced chroma so tinted chips don't shout.

### 2. Rebuild `.glass` / `.glass-strong` for light mode

Light-mode override block:
- `.light .glass`: background `var(--card)`, hairline border `oklch(0.22 0.02 260 / 10%)`, shadow = **stacked hairlines + a single soft ambient**, not a drop shadow:
  ```
  box-shadow:
    inset 0 0 0 1px oklch(1 0 0 / 60%),
    0 1px 0 oklch(0.22 0.02 260 / 4%),
    0 12px 24px -20px oklch(0.22 0.02 260 / 18%);
  ```
- `.light .glass-strong`: background `var(--card-elevated)`, slightly deeper ambient. No blur.
- Kill the `::before` gradient highlight in light mode — it reads as smudged.
- Remove `--shadow-glow` from anything decorative in light — replace with a hairline ring in primary at 20% for CTAs.

### 3. Hero / landing (`src/routes/index.tsx`)

- Swap the aggressive radial gradients in `--gradient-hero` for a **very** subtle warm wash: `radial-gradient(ellipse at 20% 0%, oklch(0.7 0.08 60 / 8%), transparent 60%)` + a `background: var(--background)` base. No cyan splash.
- The big cognitive ring on the right currently sits on empty white — wrap it in a `.glass` card with a hairline so it looks placed, not floating.
- Reduce the `text-gradient-cyan` on "understood." to a **solid** ink color in light mode (or a very tight gradient from foreground → primary at 92/8). The current teal fade reads as a Word Art moment on white.
- `bg-grid` in light: drop opacity to 4% and tint with foreground, not cyan.

### 4. Nav + CTAs

- Nav pill: background `var(--card)` with a `1px` hairline, not pure white — sits on the paper.
- Primary CTA "Open workspace": keep filled primary but drop the glow shadow in light; use a `1px` inset highlight + soft ambient.
- Theme toggle pill: same treatment — hairline, no shadow.

### 5. Authenticated shell (`src/routes/_authenticated.tsx`, learn/teacher dashboards)

- Header bar: `bg-background/80` with a `border-b border-border` hairline. No blur backdrop in light.
- Dashboard cards inherit the new `.glass` recipe automatically.
- Stat number blocks: numerals in `text-foreground`, labels in `text-muted-foreground` at `text-[10px] uppercase tracking-[0.22em]` (already the pattern; will read correctly once tokens change).
- Streak / review / status chips: keep the tint-on-token pattern but chroma is already reduced by new state tokens, so they'll stop shouting.

### 6. Alternating section rhythm on landing

- Wrap every other section in `bg-[color:var(--background-alt)]` so the page has bands instead of one endless white plane. This alone kills 60% of the "cheap" feeling.

### 7. Grain

- Bump `.noise` opacity to 4% in light (currently 6% white noise which is invisible on white) and switch the SVG turbulence values to a warm tint via `mix-blend-multiply`. Gives paper texture.

## Files touched

- `src/styles.css` — full `.light` block rewrite, new `.light .glass` / `.light .glass-strong` recipes, new `--background-alt` and `--card-elevated` tokens, `.light .bg-grid` / `.light .noise` overrides, `.light .text-gradient-cyan` override.
- `src/routes/index.tsx` — wrap cognitive ring in a glass card, add alternating `bg-[color:var(--background-alt)]` bands per section, remove hero cyan splash in light via token change (no per-component change needed beyond section banding).
- `src/routes/_authenticated.tsx` — header hairline instead of blur in light (single className tweak).
- No changes to `src/routes/_authenticated/learn/index.tsx`, teacher routes, or lesson player — they already use semantic tokens and will inherit the new palette.

Pure CSS + a handful of className additions. No logic, no data, no routing.

## Verification

Build, then Playwright screenshots of `/`, `/auth`, `/learn`, `/teacher` at 1440×900 in `.light`. Confirm:
- Cards have visible edges against the canvas.
- No white-on-white text.
- No cyan splash or fake glow in light — accent used only on CTAs and one link color.
- Sections alternate warm-paper / slightly-deeper-paper bands.
