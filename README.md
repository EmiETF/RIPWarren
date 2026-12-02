# Your Berkshire Year

A small static web app in memory of Warren E. Buffett (August 30, 1930 – December 1, 2026). Enter your name and birth year (1930–2025) to see:

- the defining financial event of that year and what Buffett / Berkshire Hathaway did about it,
- a link to that year's Berkshire shareholder letter on berkshirehathaway.com,
- a 3D "Snowball Run": $1,000 rolls down a 61-year mountain from your birth year, growing or shrinking by Berkshire's actual return each year, past gold crystals (Berkshire), ice pillars (S&P 500), red shards (down years), decade arches and event signposts, ending in a burst of gold coins at the foot of the hill, beside a memorial stone,
- quiet background music: an original hymn-like piece in D major, synthesized live in the browser (Web Audio API), with a plucked string as a nod to Warren's ukulele. It starts when you open your letter and has an on/off button,
- share options: share link (`#1987-Ada-Lovelace`), X / LinkedIn / Facebook, native share sheet, and a downloadable 1200×630 PNG card.

## Run

No build step. Serve the folder with any static server:

    python3 -m http.server 8000

then open http://localhost:8000.

## Files

- `index.html` – layout and styles
- `data.js` – per-year events (1930–2025), Berkshire and S&P 500 annual % changes (1965–2025), letter URL rules
- `scene.js` – the 3D "Snowball Run" (Three.js r128 + bloom post-processing)
- `music.js` – the background music (no audio files)
- `app.js` – UI, letter card, sharing

## Data notes

The events are a hand-curated summary, not text extracted live from the letters. Browsers can't fetch berkshirehathaway.com from another site (no CORS), so the app links to the original letters instead. Annual returns come from the performance table in Berkshire's 2025 annual report (2025: Berkshire +10.9%, S&P 500 +17.9%). Compounding the one-decimal figures lands within rounding of the published 1965–2025 totals (6,099,294% and 46,061%).

Unofficial fan memorial, not affiliated with Berkshire Hathaway Inc.
