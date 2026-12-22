# Preflop trainer

A small app for practising which poker hands to raise and which to fold before the flop: six-player No-Limit Hold'em cash, 100 big blinds, when everyone before you has folded.

It works offline and saves progress only on the device you use.

## Put it on an iPhone

Open the site in Safari, tap Share, then **Add to Home Screen**. Practise from that icon: it keeps its own progress, separate from Safari's.

## Files

- `index.html`: the whole app
- `sw.js`: keeps a copy on the device for offline use. If you add a file the app needs, list it here.
- `manifest.webmanifest`, `icons/`: name and icon. The PNGs are drawn from `icons/icon.svg`.
- `fonts/`: Rokkitt and Figtree, under the SIL Open Font License

There is no build step. GitHub Pages serves the `main` branch as it is.

## Credits

Ranges are from [GTO MAX AI](https://gtomax.ai/free-poker-rta-charts/), free to use with a link back. Keep the link in the app.
