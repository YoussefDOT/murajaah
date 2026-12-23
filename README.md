# مراجعة (Muraj'ah)

A web app for reviewing the Quran by listening. Pick a passage and a reciter, then decide how many times each ayah repeats, which ayahs are joined to it, and how long the silences are. It installs like an app and works offline.

## Run it

```bash
npm install
npm run dev
```

`npm test` checks the repetition engine and the page data. `npm run build` writes the site to `dist`. Every push to `main` deploys to GitHub Pages.

## Where the Quran text comes from

- **Text and font:** King Fahd Glorious Quran Printing Complex (KFGQPC), Hafs. The app shows this text unchanged.
- **Lines and pages:** the 1421H Madinah layout, 15 lines a page, with positions from the Quran.com API.
- **Check:** `scripts/verify-quran.mjs` compares all 6,236 ayahs with Quran.com (letters and marks) and Tanzil (letters). It stops with an error if anything differs beyond the documented spelling-convention exceptions.
- **Recitations:** [EveryAyah](https://everyayah.com), one file per ayah. Only complete recordings are listed.

`npm run data` downloads the sources again and runs the check. `node scripts/build-data.mjs` then rebuilds the files in `public/q` and `public/d`.

## How it is put together

| Path | What it does |
| --- | --- |
| `src/core/plan.ts` | The repetition engine: rounds, repeats, joined ayahs, silences |
| `src/core/player.ts` | Plays a plan through one audio element, silences included |
| `src/core/audio-store.ts` | Downloads recitations and keeps them on the device |
| `src/app/mushaf.ts` | The mushaf view. Only the pages near the screen exist |
| `src/boot.ts` | The install page and its states |
| `src/sw.js` | Offline support |

## Credits

Photos are from Unsplash; the photographers are listed inside the app. Icons are from [Lucide](https://lucide.dev). The interface font is Thmanyah Sans, which has its own licence and may not be extracted or reused from this repository.
