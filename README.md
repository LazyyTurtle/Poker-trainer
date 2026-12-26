# Preflop trainer

A small app for practising which poker hands to raise and which to fold before the flop: six-player No-Limit Hold'em cash, 100 big blinds, when everyone before you has folded.

It works offline and saves progress only on the device you use.

## Practise the hands you miss

Tap **My misses**, or **Practise these** on the Progress tab. It brings back each hand in the seat where you missed it, the most missed ones most often, until you get it right twice in a row. About one hand in four is a similar hand you aren't missing, so you can't just memorise the answers.

## Analyse your GGPoker hands

In GGPoker, open PokerCraft, choose your games and download the hand history. In the app, tap **Analyse**, then **Upload hand history**, and pick the .zip or .txt files. No-Limit Hold'em cash and tournament hands are read; uploading the same hand twice counts it once. The hands stay on the device. Reading .zip files needs iOS 16.4 or later.

You get your stats, how often you open from each seat, and the preflop decisions that differ from the charts. Only spots the charts cover are judged: everyone before you folded, you are not the big blind, nobody straddled, and the stacks are 70 to 150 big blinds (cash) or at least 40 (tournaments, as a rough guide).

## Put it on an iPhone

Open the site in Safari, tap Share, then **Add to Home Screen**. Practise from that icon: it keeps its own progress, separate from Safari's.

An iPhone keeps the icon it had when you added the app. To get a new one, open the app from the old icon, tap **Progress**, then **Copy progress**. Add the app again from Safari, open it and tap **Paste progress** on the same tab. Delete the old icon only once your progress shows in the new one. Uploaded hand histories don't move, so upload those files again.

## Files

- `index.html`: the app
- `analyse.js`: reads hand histories and works out stats and leaks
- `tests/`: run with `node --test`
- `sw.js`: keeps a copy on the device for offline use. If you add a file the app needs, list it here.
- `manifest.webmanifest`, `icons/`: name and icon. The PNGs are drawn from `icons/icon.svg`.
- `fonts/`: Rokkitt and Figtree, under the SIL Open Font License

There is no build step. GitHub Pages serves the `main` branch as it is.

## Credits

Ranges are from [GTO MAX AI](https://gtomax.ai/free-poker-rta-charts/), free to use with a link back. Keep the link in the app.
