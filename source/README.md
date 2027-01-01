# GTO Trainer: source

How the app works, and how to build, test and release it. The built app is the top level of this repository.

## 1. What it is

A poker practice app for a phone. It deals 6-max No-Limit Hold'em cash hands on a dark green table, asks for one decision, grades it against solver answers in big blinds (bb), and reports which spots cost the player the most.

It is plain HTML, CSS and JavaScript with no framework, no server and no build tooling beyond two short Python scripts. All answers were solved in advance and ship as JSON files.

## 2. Where everything lives

| What | Where | Notes |
|---|---|---|
| Live app (home screen version) | https://gto-trainer-sigma.vercel.app | Vercel project `gto-trainer`.  Results are stored on the phone only. |
| Repository | https://github.com/LazyyTurtle/Poker-trainer | Public. The top level of `main` is the **built** home screen version. The source is in `source/`. |
| Source | `source/` in the repository | `app/`, `pwa-src/`, `tools/`, `vercel/` |
| GitHub Pages address | https://lazyyturtle.github.io/Poker-trainer/ | Still shows the older Preflop trainer. See section 10. |
| Older Preflop trainer | Commit `80bb55d` in the repository | Has a GGPoker hand history upload that this app lacks. |

## 3. What works today

- **Home**: daily streak, today's 20-hand session, weekly progress with an all-time average, where the answers come from, and moving results between copies.
- **Practice**: table, one decision per hand, feedback with the solver's mix, the whole preflop range as a 13 by 13 grid, then a summary with a replay of the mistakes.
- **Leaks**: cost per seat on a table map, then the costliest spots with the way the player leans ("You fold 62%. The solver folds 33%"). Tapping a spot starts a session on it.
- **Home screen version**: own icon, full screen, works offline after the first load, updates itself.
- Keyboard: F, C and R to act, N for the next hand.

## 4. How the app decides things

All of this is in `app/logic.js`, which has no page code and is covered by `tools/test_logic.js`.

| Rule | Value |
|---|---|
| Session length | 20 hands |
| Random check hands in each session | 4. Progress is measured on these only, so drilling weak spots never looks like getting worse. |
| Hands missed before | Up to 6 a session. They come back at once, then after 1, 3 and 7 days, and leave after 4 good answers in a row. |
| Remaining hands | Until 120 hands are played: one from each of the least-played spots. After that: the 3 biggest leaks, split roughly 50/30/20. |
| A good answer | Costs 0.05 bb or less, or the solver picks it at least 10% of the time. Good answers count as zero loss. |
| Obvious hands | Dealt at 20% of their natural rate and counted 5 times in leak averages to compensate |
| Leak cost | Average loss in the spot × how often it comes up per 100 hands dealt |
| Hands that count towards leaks | The last 60 days, reaching further back when a spot has fewer than 30 hands. Hands repeated because they were missed (`k: 'v'`) are left out. |
| Enough hands to trust a result | 30 |
| Streak | A day counts when a 20-hand session is finished, in the phone's local time. One missed day per Monday-to-Sunday week is forgiven. Replays of mistakes are shorter than 20 hands and don't count. |
| All-time average | Loss per 100 over every random check hand ever played |

## 5. The solved game

Solver: [GTOpen](https://github.com/MatthewPDingle/GTOpen) v1.130.1, commit `a3978fd6057c35b6c2ece47415832c1be4c34780`, Apache 2.0.

**Preflop** (settings in `tools/gt.py`)
- 6 players, 100 bb each, blinds 0.5 and 1, no ante.
- Opens to 2.5 bb, or 3 bb from the small blind. No limping in this game (limps are solved separately, below).
- 3-bets are 3x in position and 4x out of position. 4-bets are 2.3x and 2.4x. At most 4 raises.
- The hijack and cutoff can only raise or fold against an open. This was done to keep the solve manageable.
- 450 iterations, with a remaining gap of 0.028 bb in total.
- 50 spots exported: 5 opens, 15 against an open, 15 against a 3-bet and 15 against a 4-bet.

**Flop**
- Big blind calling one raise: 25 boards against the button, and 12 each against the cutoff, hijack and under the gun. The boards are in `tools/flops_bb.py`.
- Turns: 24 of those flops (6 per raiser) with four turn cards each, in `tools/turns.py`. Lines: the raiser is checked to after a called flop bet (`barrel`), the big blind faces that second bet (`vs-barrel`), and the big blind acts first after both checked the flop (`probe`). Solved to 0.2% of the pot, because the big blind's rare raises need it. The turn line follows whichever flop bet size the solver prefers.
- To test how settled an answer is, restart the solver first. Solving the same spot again carries on from the last solution and flatters the comparison.
- Limped pots and bigger raises (`tools/extra.py`, `tools/limps.py`, `app/data/open3.json`, `open4.json`, `limp-<seat>.json`; built into `data/more.json`): 43 more spots before the flop, in their own groups (`vs-big`, `vs-limp`) with new ids, so saved results are untouched. They carry `more: 1`, which keeps them out of the random check hands, so the progress bars measure the same mix as before.
  - Bigger raises: the same game with every raise at 3 bb, then at 4 bb. Only the answers to the raise are used.
  - Limps: one player limps and the seats behind act. The limper's hands are an assumption, about a fifth of all hands: pairs 77 to 22, most suited aces, kings and connectors, and weaker offsuit high cards (`LIMP` in `limps.py`). After limping, that player plays as well as possible. The small blind's limping hands are the solver's own. Raises over a limp are to 4 bb, or 5 bb from the blinds (3.5 bb against the small blind).
  - How often they come up (8% limps, a third of raises near 3 bb, a tenth near 4 bb) is an estimate used for the leak costs, in `tools/build.py`.
  - Limping behind with four players in is the least certain value, since the solver can only estimate pots with that many players.
- Tournaments (`tools/mtt.py`, `app/data/mtt-<stack>.json`): eight players, equal stacks of 10, 15, 20 and 25 bb, 0.125 bb ante each, no rake, chips only (no payout pressure). All in or fold at 10 bb. Deeper, a raise to 2 bb (small blind 2.5) or all in; re-raises are all in; only the big blind calls a small raise; no limping. Brendan agreed the table setup. Spots have a `stack`, ids start with `m<stack>-`, and `invested` leaves out the ante.
- A session is all cash or all tournament (`isTour` in `app/logic.js`). Progress, plan, repeats and Leaks use one game at a time; the streak and backup use both. `pt.mode` remembers the switch, and the open tournament session is in `pt.current.m`.
- Values assume the player follows each action up as well as possible (`/api/exploit` in GTOpen, which its own practice mode uses). Until 30 December 2026 they came from `/api/node`, which assumes the solver's own follow-up. That is untrained after plays it never makes, so some flop mistakes looked several bb too expensive. Results saved before then keep their old costs.
- Flops make up about 14% of the random check hands however many boards there are (`checkWeight` in `app/logic.js`), so the progress bars stay comparable. Turns are never random check hands.
- Each board gives 3 decisions: the button after a check, and the big blind against each of two bet sizes (33% and 75% of the pot).
- Solved to the river with few bet sizes. Remaining error is 0.30% to 0.59% of the pot.
- There are no turn or river decisions in the app.

**Rake**
- 5%, capped at 10 bb ($0.20) with five or more players dealt in. Pots that end before the flop are raked only after a 3-bet (`rake_threebet` in GTOpen).
- These figures come from review sites ([PokerWired](https://www.pokerwired.com/poker-sites/rake/rake-structure-at-gg-poker-20240423-0001/), [YourPokerDream](https://www.yourpokerdream.com/overview-dealspartner/gg-poker-network/ggpoker-rake/)). GGPoker's own page wasn't found.
- The jackpot fee on pots of 30 bb or more is not included.

**How far to trust it**
- GTOpen estimates preflop hand values after the flop instead of solving every street, so close preflop decisions really are close.
- One river spot with a known answer was checked by hand and matched.
- Checked against other solvers on 1 January 2027. Pokalab (pokalab.com/tools/preflop-charts, same GGPoker rake rule and raise sizes, cap 8 bb) and the app agree within 3 points on how often each seat raises first and how often the big blind folds to each seat. GTO Preflop (gtopreflop.com/posts/big-blind-defense) names 24 big blind hands against a button raise: none of its preferred plays would be marked wrong here, and the values it gives are within about 0.07 bb. The limp and 3 and 4 bb raise answers, other spots hand by hand, and play after the flop have not been compared.
- 738 of 5,536 preflop hands are shown in the range grid but never dealt, because the solver's frequencies and values disagreed there or the hand almost never gets that far. `tools/build.py` flags them.

## 6. Source layout

```
app/            index.html, style.css, logic.js (rules), app.js (screens, saving)
app/data/       raw solver output: preflop.json and one flop file each: flop-<board>.json against the button, flop-<seat>-<board>.json against the others; turn-<seat>-<flop>.json for turns
pwa-src/        home screen extras: pwa.js, sw.js, icon.svg, icons/, fonts/ (Barlow, OFL)
tools/build.py  app/ -> dist/   the version inside Claude
tools/pwa.py    dist/ -> pwa/   the home screen version, with a version stamp in sw.js
tools/test.sh   builds both and runs every test
tools/gt.py, trial.py, export_pre.py, flops_bb.py, turns.py   solver scripts
tools/icons.js  redraws the icon PNGs from icon.svg
vercel/         the two files used to deploy
```

`dist/` and `pwa/` are generated. Edit `app/` and `pwa-src/`, never those.

## 7. Data formats

**A spot** in `preflop.json`: `id` (`vs-open-BB-BTN`), `sit` (`open`, `vs-open`, `vs-3bet`, `vs-4bet`, `cbet`, `vs-cbet`), `seat`, `vs`, `prob` (chance of reaching it), `pot`, `invested`, `live`, `actions`, `hands`.

**A hand** inside a spot: `[reach, [frequency per action], [value in bb per action]]`, with an extra `1` at the end if it must not be dealt. Preflop hands are classes such as `AKs`. Flop hands are exact cards such as `Kc9s`.

`flops.json` lists the flop spots without their hands. The hands load from the flop's own file when first needed. Button spots keep their first ids (`vs-cbet-BB-<board>-1`), and the others name the raiser (`vs-cbet-BB-CO-<board>-1`). `vs` is the other player. `turns.json` lists the turn spots: `board` has four cards, `turn` is 1 and `lead` is the flop bet in bb.

**Saved results**: a list of sessions, `{id, start, kind, items}`. `kind` is `daily`, `focus` or `replay`. Each item is one answer:

| Field | Meaning |
|---|---|
| `s`, `g` | Spot id, and its group such as `vs-open-BB` |
| `h`, `x` | Hand, and the exact cards shown |
| `k` | `r` random check, `w` chosen spot, `v` a hand missed before |
| `a`, `c` | Action index, and its kind: 0 fold, 1 call or check, 2 bet or raise |
| `l` | Loss in bb, 0 if good |
| `w` | Weight: 5 for an obvious hand, otherwise 1 |
| `m` | Solver's fold, call and raise percentages |
| `t`, `y` | Time in milliseconds, and the action as text |

Storage: `localStorage` keys `pt.sessions` and `pt.current` (the open session). The version inside Claude also writes each session to its database at `data/users/<user id>/<session id>`.

**Results codes** (Copy results and Paste results) are `PT1.` followed by base64 of the deflated JSON. Pasted data goes through `T.clean`, which drops anything with the wrong shape. Merging keeps the longer copy of each session, so pasting twice is safe.

If you rename spot ids or groups, old results stop matching. Keep the ids stable or write a conversion.

## 8. Building and testing

Needs Python 3, Node 22 or later, and Playwright with Chromium installed globally (`npm i -g playwright && npx playwright install chromium`). The scripts were only run on Linux.

```
sh tools/test.sh
```

This takes about a minute and covers the grading and leak rules, a simulated player whose planted leak must be found, the streak, three full sessions at three screen sizes, moving results, offline play updating, the warning when results can't be saved, and the question before a leak replaces an open session. Pass a folder holding commit `80bb55d` to also test taking over from the old app:

```
sh tools/test.sh /path/to/old-preflop-trainer
```

The built `pwa/` should match the top level of the repository file for file, apart from `README.md`, `.nojekyll` and `source/`.

## 9. Releasing a change

A change has to go to three places, because none of them updates the others.

1. **Build and test** with `sh tools/test.sh`.
2. **Repository**: copy the contents of `pwa/` over the repository root, keep `README.md` and `.nojekyll`, copy your changed source into `source/`, commit and push to `main`. `sw.js` gets a new version stamp automatically. Without one, phones keep the old copy.
3. **Vercel**: this project isn't connected to GitHub. Put the new commit hash in `vercel/build.sh`, then deploy that folder to the `gto-trainer` project as production. For example, run `npx vercel --prod` inside `vercel/` after linking it to the project. The existing deployment was made through Vercel's API with the same two files, so the command line route hasn't been tried.
4. **Version inside Claude**: publish the contents of `dist/` to the artifact. It needs the `db`, `user` and `ui` capabilities it already has.

Installed phones download a new version in the background and switch to it on a later open, so it can take two opens to show.

Never commit anyone's results. The repository and the site are public.

### Solving again

Needed if the stakes, rake, stack size or bet sizes change.

1. Install Rust 1.98 or later, clone GTOpen at the commit above, and run `cargo build --release -p server`.
2. From the GTOpen folder, start `./target/release/gto-server`. It listens on port 3737.
3. Change the settings in `tools/gt.py`. The flop rake is set separately in `tools/flops_bb.py`, and the game description shown in the app is in `tools/export_pre.py`.
4. From `tools/`, run these in order:
   ```
   python3 trial.py '[1,2]' 900      # preflop solve, about 7 minutes on 4 cores
   python3 export_pre.py             # writes app/data/preflop.json
   python3 flops_bb.py ../flops_new   # 61 flops, about an hour, up to 2 GB; copy them to app/data after
   python3 turns.py ../turns_new     # 24 flops with turns, about 45 minutes; copy them too
   python3 mtt.py ../mtt_new 10 15 20 25   # tournaments, about 6 minutes; needs only the running server, copy them too
   python3 extra.py 3; python3 extra.py 4; python3 limps.py 1800 SB BTN CO HJ UTG   # bigger raises and limps, about 30 minutes, written to app/data
   ```
5. Build, test and release as above.

`flops_bb.py` takes its ranges from `app/data/preflop.json`, so it also runs on its own. If it stops, run it again and it carries on with the flops that are missing.

## 10. Known problems and limits

- **GitHub Pages is stuck.** The site update has been waiting in GitHub's queue since 18:25 UTC on 30 December, and cancelling and restarting it didn't help. The cause is unknown. That is why the app is on Vercel. If the queue clears, the old address will switch to this app by itself.
- **Results exist only on the phone** in the home screen version. Deleting the icon deletes them. There is no backup except Copy results.
- **The two versions don't sync.** Results move only by copying a code.
- **iPhone testing is light.** The automated tests run in Chromium, not Safari.
- **The hijack and cutoff never call an open**, because of how the game was solved.
- **Rake is second-hand** and leaves out the jackpot fee.
- **Tables with fewer players**, other stack sizes, two or more limpers, play after a limp, and pots with three or more players aren't covered.

## 11. What could come next

Nothing here has been started, and the order is a suggestion.

1. Tournament hands. None are in the app.
2. More postflop spots: turns, rivers, 3-bet pots and other seats.
3. GGPoker hand history upload. The old app's `analyse.js` at commit `80bb55d` already reads those files and could be reused.
5. Syncing or backing up results.

## 12. Credits and licences

- Solver answers made with GTOpen (Apache 2.0). No GTOpen code is in the app.
- Barlow typeface, SIL Open Font License, included in `pwa-src/fonts/`.
- The app itself has no licence file yet, although its repository is public.
