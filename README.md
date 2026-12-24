# مراجعة (Muraj'ah)

A web app for reviewing the Quran by listening. Pick a passage and a reciter, then decide how many times each ayah repeats, which ayahs are joined to it, and how long the silences are. Hide the text to test your memory, then bring it back by aya, line or word: with buttons, a bar you pull, a Bluetooth button, or the reciter's voice. It installs like an app and works offline.

## Run it

```bash
npm install
npm run dev
```

`npm test` checks the repetition engine and the page data. `npm run build` writes the site to `dist`. Every push to `main` deploys to GitHub Pages.

## Where the Quran text comes from

- **Text:** King Fahd Glorious Quran Printing Complex (KFGQPC), Hafs. The app shows this text unchanged.
- **Lines and pages:** the 1405H Madinah print, the one most copies in Egypt follow, 15 lines a page. Positions come from the Quran.com API. Three lines that the API starts one word early are corrected in `scripts/build-data.mjs`.
- **Handwriting:** each page has its own font, one glyph for each word, loaded from [Quran Foundation](https://quran.foundation) while reading. Its [terms](https://api-docs.quran.foundation/legal/developer-terms/) do not allow a copy in this repository. Without a connection, a page whose font the browser has not kept shows the same lines in the bundled KFGQPC Hafs font.
- **Check:** `scripts/verify-quran.mjs` compares all 6,236 ayahs with Quran.com (letters and marks) and Tanzil (letters). It stops with an error if anything differs beyond the documented spelling-convention exceptions.
- **Recitations:** [EveryAyah](https://everyayah.com), one file per ayah. Only complete recordings are listed.
- **Word timings:** [quran-align](https://github.com/cpfair/quran-align) by Colin Fair, CC BY 4.0, packed into `public/w`. It covers 12 of the reciters. The others use an average rhythm, so their words can appear about a second early or late.

`npm run data` downloads the sources again and runs the check. `npm run pages` then measures every line in Chrome and rebuilds `public/q`, `public/d` and `public/w`.

## How it is put together

| Path | What it does |
| --- | --- |
| `src/core/plan.ts` | The repetition engine: rounds, repeats, joined ayahs, silences |
| `src/core/player.ts` | Plays a plan through one audio element, silences included |
| `src/core/audio-store.ts` | Downloads recitations and keeps them on the device |
| `src/app/mushaf.ts` | The mushaf view. Only the pages near the screen exist |
| `src/core/hand.ts` | Loads the handwriting of the pages near the screen |
| `src/core/veil.ts`, `src/app/veil.ts` | Hidden text: what is covered and what the next step shows |
| `src/core/press.ts`, `src/app/remote.ts` | External and earphone buttons: press, double press, long press |
| `src/boot.ts` | The install page and its states |
| `src/sw.js` | Offline support |

## Credits

Photos are from Unsplash; the photographers are listed inside the app. Icons are from [Lucide](https://lucide.dev). The interface font is Thmanyah Sans, which has its own licence and may not be extracted or reused from this repository.
