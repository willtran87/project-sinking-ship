---
description: UI rendering, CSS animation, and asset performance rules for Project Sinking Ship
---

# UI & Rendering Performance Rules

Follow these guardrails whenever adding or modifying CSS effects, room dioramas, animations, icons, or visual assets in this project:

## 1. Compositor-Only Animations (`transform` & `opacity` Only)
- Animate **only** `transform` (`translate3d`, `translate`, `rotate`, `scale`) and `opacity` in `@keyframes` and frequent transitions.
- **Never** animate `filter` (`brightness`, `drop-shadow`, `blur`, `hue-rotate`, `saturate`), `backdrop-filter`, `box-shadow`, `background-position` on large layers, or layout properties (`width`, `height`, `top`, `left`, `margin`, `padding`).

## 2. Pre-Bake Glows, Shadows, and Color Grading Offline
- Do **not** use runtime `filter: drop-shadow(...)` or `filter: brightness(...) / saturate(...)` on animated elements, hovered icons, or room overlays. Pre-bake outer glows, drop shadows, and brightness/saturation adjustments directly into the `.webp` asset offline and set `filter: none` in CSS.
- **Parent / Overlay Filter Ban on Multi-Layer Containers:** Never leave a CSS `filter` on a parent container (such as `.room.has-diorama`) that holds continuously animating child layers, and never leave `backdrop-filter` on an overlay (such as `.water`) sitting over moving child sprites. Use zero-filter `opacity` washes (e.g., `.lp-power` or `::after` pseudo-elements) instead so the browser never flattens child layers into a 60fps offscreen shader pass.

## 3. Strict Layer & DOM Pruning (`will-change` and `display: none`)
- **Hide inactive overlays completely:** Any overlay or effect element not active in the current state (e.g., `.tape` when not `.s-patched`, `.weld` when not `.s-fixed`, `.spray` when dry, `.actor` when not stamping) must use `display: none`—never `opacity: 0` alone—so inactive elements cost zero paint and zero compositor quads across the 3×3 room grid.
- **Scope `will-change` to active motion only:** Never place permanent `will-change: transform` on props or elements that sit idle in dry/default states (remember `.ship` bobs every frame, so excess promoted layers multiply compositor overdraw—especially across 9 rooms). Apply `will-change` only under the active state selectors (`.s-leaking`, `.s-flooded`, `.ship.lurch`, etc.) and reset to `will-change: auto` when static.

## 4. Right-Sized Assets & Encoding
- **Match display resolution (`≤ 2×`):** Resize icons, patches, and decoupled room props to at most `2×` their maximum rendered CSS pixel size before saving. Never bind large full-scene textures (e.g., `1376×256` world layers) inside tiny clipped UI cutouts when a CSS gradient or tiny sprite suffices.
- **Avoid bloated lossless `VP8L` WebPs for large/medium art:** Encode room backgrounds, patches, and icons with high-quality WebP (`quality: 90–92, method: 6`) rather than raw lossless `VP8L` unless exact 1-bit pixel masks require it, and crop decoupled room props tightly to their non-transparent bounding boxes.

## 5. Build & Verification Discipline
- `vite preview` serves from `dist/`—always run `npm run build` after modifying `src/` or `public/` before verifying changes on the preview server.
- When adding multi-layer room dioramas, verify all room states (`s-dry`, `z-S/z-M/z-L s-leaking`, `s-patched`, `s-fixed`, `s-flooded`) to ensure zero mid-air prop drift, zero parent `filter`/`backdrop-filter` regressions, and bounded GPU layer counts.
