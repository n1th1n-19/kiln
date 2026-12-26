# Kiln

Throw a pot on a spinning wheel, glaze it, fire it, and ring it.

**[kiln.daystack.space](https://kiln.daystack.space)**

![A blue glazed pot on the wheel, with more pots on a shelf below](public/share.jpg)

- **Shape it.** Press the clay in or pull it out, and drag the rim up.
- **Choose a clay.** Earthenware, stoneware and porcelain each look different and have their own voice.
- **Carve it.** Draw rings and waves as the wheel turns, or stop it and draw a pattern that repeats around the pot.
- **Glaze it.** Seven glazes in up to three coats. Drag the edge of each one, and they run together in the fire.
- **Fire it.** The real colours show only afterwards. Now and then the kiln does something nobody chose. There are six surprises to find.
- **Ring it.** Big pots ring low and small ones ring high. Your pots stand on a shelf that you can play.
- **Break it.** Then hold your finger on the pieces to push them together and fill the cracks with gold, as in kintsugi. A mended pot rings more softly.
- **See the pot of the day.** Everyone gets the same one, and you can keep it.
- **Play a tune.** Record it on your pots and hear it back.
- **Send it.** A link holds the whole pot, or the tune with its pots. It works without a server.
- **Keep it.** Save a large picture, a video of the pot turning once as it rings, or a file for a 3D printer.

Every sound is a recording of something real: struck pots, a potter's wheel, and a wood-fired anagama kiln. They are all in the public domain. See [the list](src/recordings/LICENSE.md).

There are no accounts. Your pots stay in your browser. The site at kiln.daystack.space counts visits with [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/), which uses no cookies and is not told about your pots. Your own copy of Kiln does not include it.

## Run it

You need Node 22 or later and pnpm.

```
pnpm install
pnpm dev
```

`pnpm build` checks the types and builds the site into `dist`. `pnpm test` tests that build in a real browser, using [agent-browser](https://github.com/vercel-labs/agent-browser). If your computer has a graphics chip, `GPU=1 pnpm test` is much faster.

## How it works

| File | What it does |
|---|---|
| `src/pot.ts` | What a pot is: 48 widths, a height, a clay, coats of glaze and carved lines. Shaping, and the note it rings |
| `src/carving.ts` | Cuts lines into a flat picture of the pot's wall |
| `src/gifts.ts` | The kiln's surprises |
| `src/pot.frag.glsl` | Draws the pot, wheel, bench and fire by ray marching, with no 3D models or images |
| `src/renderer.ts` | Runs the shader, and makes the small pictures for the shelf |
| `src/wheel.ts` | Hands, keyboard, firing and ringing |
| `src/shelf.ts` | Keeps your pots and lets you play them |
| `src/sound.ts` | Plays the recordings |
| `src/tune.ts` | Records a tune and plays it back |
| `src/pack.ts` | Packs a pot or a tune into a link, and checks what comes out of one |
| `src/film.ts` | Makes the picture and the video |
| `src/cracks.ts` | Where a pot breaks |
| `src/print.ts` | Makes the file for a 3D printer |
| `src/today.ts` | The pot of the day |
| `src/clays.ts` | The clays and glazes |

## Licence

[MIT](LICENSE) for the code, CC0 for the recordings. The fonts and the video libraries have [their own licences](public/third-party.txt). To help, see [CONTRIBUTING.md](CONTRIBUTING.md).
