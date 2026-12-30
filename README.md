# GTO Trainer

A small app for practising 6-max No-Limit Hold'em cash hands against solver answers, and for seeing which spots cost you the most. It works offline and saves results only on the device you use.

## Put it on an iPhone

Open the site in Safari, tap Share, then **Add to Home Screen**. Play from that icon: it keeps its own results, separate from Safari's.

To carry results from another copy, open **Move your results** at the bottom of the home screen there and tap **Copy results**. Then tap **Paste results** in the same place in the new one.

## What the answers cover

- 100 big blinds, opens to 2.5 bb (3 bb from the small blind), with rake of 5% capped at 10 bb. Pots that end before the flop are raked only after a 3-bet.
- 50 preflop spots, and button against big blind on 25 flops.
- The hijack and cutoff can only raise or fold against an open.

Preflop answers are estimates, so treat close decisions as close. Some hands where the solver hadn't settled appear in the grid but are never dealt.

## Files

- `index.html`, `style.css`, `app.js`: the screens
- `logic.js`: which hands are dealt, how answers are graded, leaks and the streak
- `pwa.js`, `sw.js`: offline copy and updates. `sw.js` lists every file and a version. Change the version whenever any file changes, or phones keep the old copy.
- `data/`: solver answers
- `fonts/`: Barlow, under the SIL Open Font License

These files are built. Edit the code in [`source/`](source/), whose README explains the rules, the solver settings, testing and releasing.

The earlier Preflop trainer, with GGPoker hand history upload, is in this repository's history at commit `80bb55d`.

## Credits

Answers were solved with [GTOpen](https://github.com/MatthewPDingle/GTOpen).
