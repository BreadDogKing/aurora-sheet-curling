# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** Aurora Sheet
**Generated:** 2026-12-30 15:16:50 · **Recolored:** 2026-12-31 (icy frost)
**Category:** Sports Team/Club
**Token files:** `tokens.json` (W3C Design Tokens Community Group JSON).
**CSS variables:** `tokens.css` (`:root` custom properties).
Token files are master-level only; `--page` overrides do not emit tokens.

---

## Global Rules

### Color Palette

| Role | Hex | CSS Variable |
|------|-----|--------------|
| Primary (ice cyan) | `#0891B2` | `--color-primary` |
| On Primary | `#ECFEFF` | `--color-on-primary` |
| Secondary (bright ice) | `#22D3EE` | `--color-secondary` |
| On Secondary | `#082F49` | `--color-on-secondary` |
| Accent/CTA (aurora teal) | `#059669` | `--color-accent` |
| Aurora light | `#2DD4BF` | `--color-aurora` |
| On Accent/CTA | `#ECFEFF` | `--color-on-accent` |
| Background (deep glacial navy) | `#04121F` | `--color-background` |
| Glacial blue | `#082F49` | `--color-glacial` |
| Foreground (frost white) | `#ECFEFF` | `--color-foreground` |
| Card (frosted glass over glacial) | `#082F49` | `--color-card` |
| Card Foreground | `#ECFEFF` | `--color-card-foreground` |
| Muted | `#0C4A6E` | `--color-muted` |
| Muted Foreground | `#A5F3FC` | `--color-muted-foreground` |
| Border | `#A5F3FC` | `--color-border` |
| Destructive (icy violet) | `#7C3AED` | `--color-destructive` |
| On Destructive | `#ECFEFF` | `--color-on-destructive` |
| Ring | `#22D3EE` | `--color-ring` |
| Team AURORA (aurora teal) | `#059669` | `--color-team-aurora` |
| Team EMBER (icy violet-blue) | `#7C3AED` | `--color-team-ember` |
| House outer ring | `#075985` | `--color-house-ring` |

**Color Notes:** Icy frost recolor (2026-12-31) of the bold broadcast
layout — layout, menus and type unchanged, black/red/gold removed.
Mapping: broadcast red accent -> ice cyan `#0891B2`/`#22D3EE`; championship
gold -> frost white `#ECFEFF` (END block, hammer strip/badge, counting
badges, lying pill) and aurora teal `#2DD4BF` (rules, highlights, meter);
near-black panels/backdrop -> deep glacial navy `#04121F`/`#082F49` with
glassmorphism frosted panels (rgba white 0.10-0.30 over glacial navy,
subtle `#A5F3FC` light border, ice-crystal corners, snow specks, cold
cyan glow, aurora ribbons). Teams: AURORA aurora teal `#059669` (dark
`#065F46`, light `#99F6E4`) vs EMBER icy violet-blue `#7C3AED` (dark
`#4C1D95`, light `#DDD6FE`) — no red. House rings are icy blue/frost
(`#075985` / `#ECFEFF` / `#0891B2` / `#ECFEFF`, aurora-teal button dot)
instead of the traditional red ring, so teal and violet stones stay
readable against them; hog/back lines are deep ice cyan `#0369A1`.

### Typography

- **Heading Font:** Bebas Neue
- **Body Font:** Source Sans 3
- **Mood:** bold, impactful, strong, dramatic, modern, headlines
- **Google Fonts:** [Bebas Neue + Source Sans 3](https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Source+Sans+3:wght@300;400;500;600;700&display=swap)

**CSS Import:**
```css
@import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Source+Sans+3:wght@300;400;500;600;700&display=swap');
```

### Spacing Variables

| Token | Value | Usage |
|-------|-------|-------|
| `--space-xs` | `4px` / `0.25rem` | Tight gaps |
| `--space-sm` | `8px` / `0.5rem` | Icon gaps, inline spacing |
| `--space-md` | `16px` / `1rem` | Standard padding |
| `--space-lg` | `24px` / `1.5rem` | Section padding |
| `--space-xl` | `32px` / `2rem` | Large gaps |
| `--space-2xl` | `48px` / `3rem` | Section margins |
| `--space-3xl` | `64px` / `4rem` | Hero padding |

### Shadow Depths

| Level | Value | Usage |
|-------|-------|-------|
| `--shadow-sm` | `0 1px 2px rgba(2,20,32,0.25)` | Subtle lift |
| `--shadow-md` | `0 4px 6px rgba(2,20,32,0.35)` | Cards, buttons |
| `--shadow-lg` | `0 10px 15px rgba(2,20,32,0.4)` | Modals, dropdowns |
| `--shadow-xl` | `0 20px 25px rgba(2,20,32,0.45)` | Hero images, featured cards |
| `--glow-cold` | `0 0 18px rgba(34,211,238,0.45)` | Active controls, sheet frame, title |

---

## Component Specs

### Buttons

```css
/* Primary Button */
.btn-primary {
  background: linear-gradient(#22D3EE, #0891B2);
  color: #ECFEFF;
  padding: 12px 24px;
  border-radius: 8px;
  font-weight: 600;
  transition: all 200ms ease;
  cursor: pointer;
}

.btn-primary:hover {
  opacity: 0.9;
  transform: translateY(-1px);
}

/* Secondary Button (frosted glass) */
.btn-secondary {
  background: rgba(236, 254, 255, 0.14);
  color: #ECFEFF;
  border: 2px solid rgba(165, 243, 252, 0.55);
  padding: 12px 24px;
  border-radius: 8px;
  font-weight: 600;
  transition: all 200ms ease;
  cursor: pointer;
}
```

### Cards

```css
.card {
  /* Frosted glass: rgba-white frost layer over deep glacial navy */
  background: linear-gradient(rgba(236,254,255,0.26), rgba(236,254,255,0.10)), #082F49;
  border: 1px solid rgba(165, 243, 252, 0.55);
  color: #ECFEFF;
  border-radius: 12px;
  padding: 24px;
  box-shadow: var(--shadow-md);
  transition: all 200ms ease;
  cursor: pointer;
}

.card:hover {
  box-shadow: var(--shadow-lg);
  transform: translateY(-2px);
}
```

### Inputs

```css
.input {
  padding: 12px 16px;
  border: 1px solid rgba(165, 243, 252, 0.55);
  background: rgba(236, 254, 255, 0.12);
  color: #ECFEFF;
  border-radius: 8px;
  font-size: 16px;
  transition: border-color 200ms ease;
}

.input:focus {
  border-color: #22D3EE;
  outline: none;
  box-shadow: 0 0 0 3px rgba(34, 211, 238, 0.35);
}
```

### Modals

```css
.modal-overlay {
  background: rgba(4, 18, 31, 0.68);
  backdrop-filter: blur(4px);
}

.modal {
  background: linear-gradient(rgba(236,254,255,0.26), rgba(236,254,255,0.10)), #082F49;
  border: 1px solid rgba(165, 243, 252, 0.55);
  color: #ECFEFF;
  border-radius: 16px;
  padding: 32px;
  box-shadow: var(--shadow-xl);
  max-width: 500px;
  width: 90%;
}
```

---

## Style Guidelines

**Style:** Glassmorphism, icy frost (bold block layout retained)

**Keywords:** Frosted glass, glacial navy, ice cyan, aurora teal, snow, ice crystals, cold glow, bold condensed type, high contrast

**Best For:** Startups, creative agencies, gaming, social media, youth-focused, entertainment, consumer

**Key Effects:** Frosted translucent panels (rgba white 0.10-0.30) with light borders, aurora ribbons, snow specks, ice-crystal corners, cold cyan glow, large type (32px+), 200-300ms

### Page Pattern

**Pattern Name:** Hero-Centric Design

- **Conversion Strategy:** One primary CTA. Let the hero dominate the initial viewport without hiding the next content cue. Use a static hero and non-pulsing CTA when reduced motion is requested; provide video controls. Pause hero media offscreen/hidden and keep the final hero message and CTA static under reduced motion.
- **CTA Placement:** Hero dominant (center/bottom) + Sticky nav CTA
- **Section Order:** Full-bleed Hero (headline + visual) > Single value prop strip > Key benefit or proof > Primary CTA

---

## Anti-Patterns (Do NOT Use)

- ❌ Static content
- ❌ Poor fan engagement

### Additional Forbidden Patterns

- ❌ **Emojis as icons** — Use SVG icons (Heroicons, Lucide, Simple Icons)
- ❌ **Missing cursor:pointer** — All clickable elements must have cursor:pointer
- ❌ **Layout-shifting hovers** — Avoid scale transforms that shift layout
- ❌ **Low contrast text** — Maintain 4.5:1 minimum contrast ratio
- ❌ **Instant state changes** — Always use transitions (150-300ms)
- ❌ **Invisible focus states** — Focus states must be visible for a11y

---

## Pre-Delivery Checklist

Before delivering any UI code, verify:

- [ ] No emojis used as icons (use SVG instead)
- [ ] All icons from consistent icon set (Heroicons/Lucide)
- [ ] `cursor-pointer` on all clickable elements
- [ ] Hover states with smooth transitions (150-300ms)
- [ ] Dark glacial mode: frost text contrast 4.5:1 minimum on panels
- [ ] Focus states visible for keyboard navigation
- [ ] `prefers-reduced-motion` respected
- [ ] Responsive: 375px, 768px, 1024px, 1440px
- [ ] No content hidden behind fixed navbars
- [ ] No horizontal scroll on mobile
