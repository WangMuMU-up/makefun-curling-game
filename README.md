# Broomweather — Curling on Slow Ice

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/WangMuMU-up/makefun-curling-game/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/WangMuMU-up/makefun-curling-game/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete curling game in the browser: four ends, four stones a side,
the hammer rule, guards, freezes and takeouts — plus one twist of its
own. Before every throw you **call the shot** (draw, guard, takeout or
freeze); make the call and your rink earns a style point, so a brave
skip can out-style a careful one even in a losing end.

The opposing skip reads the sheet and simulates candidate shots with
the same physics the game runs — friction, curl from rotation, sweeping
that carries the stone farther and straightens its line, and elastic
stone-on-stone collisions. Three difficulties, or two players on one
mouse. Sound is synthesised live: stone rumble, granite clicks, brush
swishes. No assets, no network, no build step.

## Play

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
npx serve game
```

- Move the mouse to aim; the dotted line previews the curl.
- Hold mouse or Space to charge the weight, release to throw.
- `A` / `D` set the curl, `W` for a straight stone, arrows fine-aim.
- `1`–`4` call draw / guard / takeout / freeze.
- While your stone slides, wiggle the mouse or hold `S` to sweep.
- `M` mutes.

## Handing in

`main.ts` (Node 22) copies `game/` and `screenshots/` to the output
directory and writes `dossier.json` with the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
