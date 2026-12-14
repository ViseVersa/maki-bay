# Maki Bay

[**Play Maki Bay in your browser**](https://viseversa.github.io/maki-bay/)

[![Maki Bay, a seaside sushi puzzle with Chef Miso](builds/Play-feature.png)](https://viseversa.github.io/maki-bay/)

Chef Miso has six plates and a long line of hungry guests. Tap the bright top row to send sushi onto the belt. Three of a kind anywhere on the belt make a set. Serve the chef’s favorite next for a tip.

Plan around mystery boxes, linked pieces and five-plate rush hours. Return for a daily puzzle or collect weekly charms to hang in the stall. Each deal has a solution without boosters.

<p align="center">
  <img src="previews/android-01-match.png" width="29%" alt="Two matching plates on the belt">
  <img src="previews/android-02-daily.png" width="29%" alt="Daily puzzle with one slot left">
  <img src="previews/android-03-win.png" width="29%" alt="A three-star win">
</p>

## Controls

- Tap or click a piece in the top row. On a keyboard, use keys 1–5.
- Use Undo or press Z to reverse your last tap. Escape opens the pause menu.
- Turn on **Reduce motion** in the pause menu to skip the opening wave, animated pickups and serving sequence.
- Tap the recipe book to claim rewards. The game saves progress locally on the current device and browser.

## Run locally

Open [www/index.html](www/index.html) in a modern browser, or serve the web folder with Python and visit [localhost](http://localhost:8080/).

~~~sh
python -m http.server 8080 --directory www
~~~

## Development

The same Canvas game runs in a browser and inside the Android and iOS Capacitor projects. The SDK adapters are disabled by default. Use Node 24 for the rule, progression and service tests.

~~~sh
node --test tests/*.test.cjs
~~~

If Playwright is available, run `node tools/browser-smoke.cjs` and `node tools/motion-smoke.cjs` to exercise the game in Chromium. Set `BROWSER_EXE` to use an installed Chrome or Edge executable. The motion checks simulate overlapping taps, undo, magnet pulls and linked serves. They also verify that the reduced-motion board stays still after a tap.

For native development, install dependencies with npm ci. Run npm run android to open Android Studio, or npm run ios on macOS to open Xcode.

## Publishing

GitHub Pages serves the root of the gh-pages branch. To publish a web update after committing it to main, push the web folder from a clean main checkout.

~~~sh
git push origin main
git subtree push --prefix www origin gh-pages
~~~

Lilita One and Fredoka are included under their respective [Lilita](www/art/Lilita-OFL.txt) and [Fredoka](www/art/Fredoka-OFL.txt) font licenses.
