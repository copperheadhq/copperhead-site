# Copperhead branding

The Copperhead mark is a fiducial: the circle and crosshair ticks used on a
PCB as an optical alignment target. It is the same geometry the site ships in
its favicon and navbar, extracted here as standalone masters so it can be used
anywhere without the site's CSS or fonts.

The lockup pairs the fiducial with the wordmark `copperhead`, always
lowercase, set in JetBrains Mono Bold with -0.02em tracking. The text in the
SVG masters is outlined to paths, so the files render identically whether or
not the font is installed.

![Copperhead lockup](png/copperhead-lockup-light-h128.png#gh-light-mode-only)
![Copperhead lockup](png/copperhead-lockup-h128.png#gh-dark-mode-only)

The words that go next to the mark — tagline, one-liner, bios, hero copy —
live in `COPY.md`.

## Files

| Path | What it is |
| --- | --- |
| `svg/copperhead-mark.svg` | The fiducial alone, copper for dark backgrounds (#D08F39) |
| `svg/copperhead-mark-light.svg` | Copper for light backgrounds (#A75F14) |
| `svg/copperhead-mark-black.svg`, `-white.svg` | Single-color versions for print and one-ink contexts |
| `svg/copperhead-mark-tile.svg` | The mark on a rounded near-black tile, for avatars and app icons |
| `svg/copperhead-lockup.svg` | Mark plus wordmark, for dark backgrounds |
| `svg/copperhead-lockup-light.svg` | Mark plus wordmark, for light backgrounds |
| `svg/copperhead-lockup-black.svg`, `-white.svg` | Single-color lockups |
| `png/` | Raster exports: mark at 64, 256 and 1024 px, tile at 512 px, lockups at 128 and 512 px tall |
| `png/copperhead-linkedin-banner.png`, `-light.png` | The LinkedIn company page cover, 2256 x 382 (2x of the 1128 x 191 LinkedIn asks for). Source is `diagrams/linkedin-banner.html`; regenerate with `node scripts/render-banner.mjs` |
| `kicad/copperhead-mark-5mm.kicad_mod` | The mark as a KiCad silkscreen footprint, 5 mm square, for putting on boards the agent helped design |

The site's brand page at `/brand/` serves these files straight out of this
folder (`src/pages/brand/[...file].ts`), so a re-exported file reaches it on
the next build. The page names each file it offers and fails the build if one
is missing, so renaming or removing a file here means updating
`src/pages/brand/index.astro` in the same change. Its usage rules restate the
Usage section below; keep the two in step.

The SVGs are the masters. If a size or color you need is missing, export it
from the SVG rather than scaling a PNG.

## Colors

The copper flips with the background so it keeps contrast on both:

| Token | On dark | On light |
| --- | --- | --- |
| Copper (the mark) | `#D08F39` | `#A75F14` |
| Text (the wordmark) | `#EDEDEF` | `#0A0A0A` |
| Tile background | `#15181c` | `#15181c` |

These match the `--copper` and `--text` tokens in `src/styles/global.css`.

## Usage

- Prefer the lockup where there is room; use the mark alone at small sizes or
  where the name already appears in text.
- Keep clear space around the mark equal to the length of one crosshair tick
  (about a quarter of the mark's height).
- Minimum sizes: 16 px for the mark, 90 px wide for the lockup. Below that,
  the ring closes up.
- The wordmark is always lowercase. Everywhere else, in running text, titles
  and alt text, the name is Copperhead with a capital C (see `COPY.md`). Do
  not set the wordmark in another font, recolor the mark outside the palette
  above, rotate it or add effects.
- On photographs or busy backgrounds, use the tile or the single-color
  white/black versions.

## On a board

`kicad/copperhead-mark-5mm.kicad_mod` places the mark on the front silkscreen
at 5 mm square. It is a graphic footprint: no pads, excluded from the BOM and
position files. Scale it in KiCad if you need another size, and keep it clear
of real fiducials so it does not confuse a pick-and-place camera.

## Provenance and license

The wordmark is outlined from JetBrains Mono, which is licensed under the
SIL Open Font License 1.1. The rest of the artwork is original to
Copperhead. The files in this folder are for identifying Copperhead and
projects built with it; do not use them to imply endorsement or affiliation.
