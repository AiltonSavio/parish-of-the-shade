# Parish of the Shade

A pause-and-plan roguelike about keeping a settlement cool on a salt pan where the sun never sets.

You build around a Cooling Tower. Tall buildings block dust gales and cast shadows that move with the sun, so where you build matters as much as what you build. Fill the **Promise** bar before the **Scorch** bar fills.

## Run it

```sh
npm install
npm run dev
```

It needs WebGL 2 and no network. Without a graphics card it switches to simple graphics by itself; `?quality=low` or `?quality=full` forces one. Add `?seed=7` to the address to replay a given parish.

| Control | Action |
| --- | --- |
| Click a building, then a tile | Build (hold Shift to keep placing) |
| Escape or right-click | Stop placing |
| Drag, scroll | Turn the view, zoom |
| Space | Pause or resume |
| 1, 2, 3 | Speed |

## How it works

- `src/sim` holds the rules and never touches the page. The same seed and choices always give the same game.
- `src/sim/climate.ts` works out shade, shelter and mist for every tile.
- `src/view` draws the 3D pan with Three.js and makes the sounds. `src/main.ts` handles input and the panels.
- Shadows on screen come from the same sun and building heights as the rules, so what looks shaded is cool.
- `model` holds the Blender scripts behind `public/models` and `public/cards`.

## Change the art

With Blender 4.2:

```sh
blender -b -P model/build.py
blender -b -P model/lighten.py
python model/check.py
```

`lighten.py` makes the lighter copies that simple graphics use.

## Check it

```sh
npm run lint
npm test
npm run build
npx tsx tests/balance.ts
```

The last command plays 100 parishes with each simulated player. A test holds the balance: random placement must rarely win, and careful placement must usually win.

## Not built yet

Saving, more than one map, progress between runs, and larger threats than Husks.

## Licence

[MIT](LICENSE)
