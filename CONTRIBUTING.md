# Helping with Kiln

Bug reports, ideas and pull requests are welcome.

- Run `pnpm build && pnpm test` before you send a change.
- **New glazes, clays and surprises** go at the end of their lists in `src/clays.ts` and `src/gifts.ts`. Saved pots refer to them by place, so changing the order changes people's pots.
- **Links** that people have already sent must keep opening. If you change what `src/pack.ts` writes, raise its version number and still read the old one.
- **Sounds** must be recordings of real things, not synthesised, and in the public domain (CC0). Add the maker to `src/recordings/LICENSE.md` and the About box in `index.html`.
- Everything should work with a finger, a mouse and a keyboard, and stay calm when someone asks their device for less motion.
