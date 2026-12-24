# LI-16: Long Island Town Deck

A self-contained, mobile-first Progressive Web App (PWA) pocket music synthesizer that procedurally generates live 16-bit Game Boy Advance (GBA) JRPG themes fused with modern musical styles for **298 locations across Long Island, NY** — zero external audio samples or image assets required.

## Highlights

- **Strict 9:16 TikTok-Ready Handheld Framing:** Matte-textured pocket synthesizer chassis with TikTok Safe Zones (bottom 20% reserved for the sculpted acoustic speaker grille & serial plaque; right 15% reserved for the decorative grip spine) and a one-tap **REC VIEW** toggle that hides utility chrome for spotless one-take recordings.
- **Zero-Asset 9-Biome Web Audio GBA + Modern Fusion Engine:** Deterministic 16-bar procedural songs (8-bar A-Section, 8-bar B-Section + 2-bar harmonic turnaround, Beat-1 Hook Rule) with warm Rhodes, pan-flute, oboe, harpsichord, marimba, steel-drum, celesta, harp, choral synth pads, timpani, lo-fi/city-pop/overworld percussion, 12-bit DAC warmth, 7.5kHz warm low-pass filter, stereo ping-pong delay, and a parallel biome environmental foley bus.
- **Strict 1-Bit Animated Landmark Sprite Viewport (`96×48`):** Two-color dynamic palette rendering with 4×4 Bayer ordered dithering, tempo-synced animation, 12 bespoke Long Island Tier-1 landmarks (Montauk Point Lighthouse, The Big Duck, Jones Beach Water Tower, Fire Island Lighthouse, Oheka Castle, LIRR Commuter Rail, Greenport Carousel, Kings Park Psychiatric Center, Babylon Pond, Bay Shore Ferry, North Fork Vineyard Barn, Main Street Marquee), plus a deterministic 3-layer Tier-2 compositor for all other hamlets and a tap-to-toggle LCD Pixel Grid overlay.
- **Complete Modular Long Island Atlas (298 Locations):** Searchable **LI Atlas** drawer across four clean data shards (`nassau.js`, `suffolkWest.js`, `suffolkEast.js`, `landmarks.js`) with category pills (`ALL`, `TOWNS`, `BEACHES`, `FARMS`, `LANDMARKS`), County toggle (`NASSAU` / `SUFFOLK`), and **Random Unexplored** discovery.
- **Workshop Theme System:** 12 matte chassis themes and 12 backlit/retro screen palettes persisted in `localStorage`.
- **Creator Workflow:** `RE-ROLL` deterministic seeds, `LOCK SEED` persistence, and broadcast-ready **30-second stereo `.wav` export** capturing both the GBA synth bus and active foley ambience without clipping.

## Run Locally

```bash
npm start
# Open http://localhost:8080
```
