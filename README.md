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

Every sound is a recording of something real: struck pots, a potter's wheel, and a wood-fired anagama kiln. They are all in the public domain. See [the list](src/recordings/LICENSE.md).

There are no accounts and no tracking. Your pots stay in your browser.

## Run it

You need Node 22 or later and pnpm.

```
pnpm install
pnpm dev
```

`pnpm build` checks the types and builds the site into `dist`. `pnpm test` tests that build in a real browser, using [agent-browser](https://github.com/vercel-labs/agent-browser).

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
| `src/clays.ts` | The clays and glazes |

## Licence

[MIT](LICENSE) for the code, CC0 for the recordings. The fonts have [their own licence](public/third-party.txt). To help, see [CONTRIBUTING.md](CONTRIBUTING.md).
