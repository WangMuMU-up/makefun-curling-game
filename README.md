# Broomweather: Aurora Nights — Curling on Slow Ice

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/WangMuMU-up/makefun-curling-game/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/WangMuMU-up/makefun-curling-game/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete curling game in the browser, floodlit under the northern
lights: animated aurora and snowfall, aurora light reflected in the
ice, a big glowing house, chunky granite stones, glowing brush trails,
collision shockwaves and scoring confetti. No assets, no network, no
build step — every pixel and every sound is generated in code.

**Quick Match is the default**: two ends, four stones a side, first
stone in seconds. Classic (4 ends) and Championship (8 ends) stretch
the same game, and two players can share one mouse.

## What's on the ice

- **5 called shots** — draw, guard, takeout, freeze, raise. Call it
  before you throw (keys `1`–`5`); make the call for a style point, so
  a brave skip can out-style a careful one even in a losing end.
- **8 puzzle challenges, 24 stars** — button draws, corner pockets,
  threading the guard, freezes, doubles, clearing the house and the
  raise, each judged on the real physics with a 1–3 star rating.
- **18 feats + lifetime career stats** — called shots made, counters
  removed, best end, challenge stars and more, saved on your device.
- **3 AI skip personalities** — Pippa the Patient (guard-first), Soren
  the Surgeon (precise draws) and Vera the Viper (relentless takeouts).
  Each simulates candidate shots with the same physics the game runs:
  friction, curl from rotation, sweeping that carries the stone farther
  and straightens its line, elastic stone-on-stone collisions.
- **Aim preview with a predicted landing ring** and a verdict chip
  ("Button!", "Guard zone", "Contact → in the house"), plus a
  **sweet-spot weight bar** that shows the power zone for your call.
- **Pause, restart, settlement screen** with end-by-end breakdown,
  feats unlocked and one-click rematch; a three-step tutorial for new
  skips; **generative aurora music** and synthesised rink sound
  (rumble, granite clicks, brush swishes, fanfares), independently
  mutable.
- The hammer rule, blank ends, extra ends on a tie, shot-stone
  distance readout, and stones-remaining pips — the full club game.

## Play

Serve the folder and open it in a desktop browser:

```sh
npx serve game
```

- Move the mouse to aim; the dotted line previews the curl.
- Hold mouse or Space to charge the weight, release in the sweet spot.
- `A` / `D` set the curl, `W` for a straight stone, arrows fine-aim.
- `1`–`5` call draw / guard / takeout / freeze / raise.
- While your stone slides, wiggle the mouse or hold `S` to sweep.
- `P` pause · `R` restart · `M` sound · `N` music.

## Handing in

`main.ts` (Node 22) copies `game/` and `screenshots/` to the output
directory and writes `dossier.json` with the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
