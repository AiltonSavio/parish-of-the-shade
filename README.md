# Parish of the Shade

A pause-and-plan roguelike about keeping a settlement cool on a salt pan where the sun never sets.

You build around a Cooling Tower. Tall buildings block dust gales and cast shadows that move with the sun, so where you build matters as much as what you build. Fill the **Promise** bar before the **Scorch** bar fills.

## Run it

```sh
npm install
npm run dev
```

It draws on a 2D canvas and needs no graphics card or network. Add `?seed=7` to the address to replay a given parish.

| Control | Action |
| --- | --- |
| Click a building, then a tile | Build (hold Shift to keep placing) |
| Escape or right-click | Stop placing |
| Space | Pause or resume |
| 1, 2, 3 | Speed |

## How it works

- `src/sim` holds the rules and never touches the page. The same seed and choices always give the same game.
- `src/sim/climate.ts` works out shade, shelter and mist for every tile.
- `src/view` and `src/main.ts` draw the game and handle input.

## Check it

```sh
npm run lint
npm test
npm run build
npx tsx tests/balance.ts
```

The last command plays 100 parishes with each simulated player. A test holds the balance: random placement must rarely win, and careful placement must usually win.

## Not built yet

Finished art and sound, relics, threats, saving, and more than one map. Buildings and people are plain shapes for now.
