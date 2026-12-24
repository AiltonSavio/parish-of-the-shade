import "./view/style.css";
import { BUILDINGS, CARD_TEXT, RELICS, VOWS, type BuildingKind, type Card } from "./sim/content.ts";
import { TILES } from "./sim/grid.ts";
import * as G from "./sim/game.ts";
import { loadModels } from "./view/models.ts";
import { detectQuality } from "./view/quality.ts";
import { Sound } from "./view/sound.ts";
import { dayHour, Stage, type Selection } from "./view/stage.ts";

const el = (id: string) => document.getElementById(id)!;
const canvas = el("pan") as HTMLCanvasElement;
const modal = el("modal") as HTMLDialogElement;
const MS_PER_HOUR = 1300;
const CLICK_SLOP = 5;

const quality = detectQuality();
const sound = new Sound();
const newSeed = () => Math.floor(Math.random() * 1e6) + 1;
let game = G.newGame(Number(new URLSearchParams(location.search).get("seed")) || newSeed());
let started = false;
let speed = 0;
let elapsed = 0;
let ended = false;
const select: Selection = { hover: null, picked: null, placing: null };
let stage: Stage;

const actions: Record<string, (value: string) => void> = {
  speed: (v) => (speed = Number(v)),
  place: (v) => {
    select.placing = select.placing === v ? null : (v as BuildingKind);
    select.picked = null;
  },
  pressure: (v) => G.setPressure(game, Number(v) as G.Pressure),
  bore: () => G.setFullBore(game, !game.fullBore),
  offer: () => G.offerWater(game) && sound.water(),
  dig: (v) => G.dig(game, Number(v)),
  open: (v) => G.toggleOpen(game, Number(v)),
  demolish: (v) => G.demolish(game, Number(v)),
  mute: () => sound.toggle(),
  quality: () => {
    localStorage.setItem("quality", quality === "low" ? "full" : "low");
    location.reload();
  },
  card: (v) => {
    modal.close();
    if (G.pickCard(game, Number(v))) sound.good();
  },
  restart: () => {
    game = G.newGame(newSeed());
    Object.assign(select, { hover: null, picked: null, placing: null });
    speed = 0;
    elapsed = 0;
    ended = false;
    modal.close();
    stage.reset(game);
  },
};
document.addEventListener("click", (e) => {
  const button = (e.target as Element).closest<HTMLButtonElement>("button[data-do]");
  if (!button) return;
  sound.click();
  actions[button.dataset.do!]?.(button.dataset.value ?? "");
  refresh();
});
modal.addEventListener("cancel", (e) => e.preventDefault());

let pressed: { x: number; y: number } | null = null;
const moved = (e: PointerEvent) =>
  !pressed || Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > CLICK_SLOP;
canvas.addEventListener("pointermove", (e) => {
  if (!started || e.buttons) return;
  const next = stage.tileUnder(e.clientX, e.clientY, !select.placing);
  if (next === select.hover) return;
  select.hover = next;
  refresh();
});
canvas.addEventListener("pointerdown", (e) => (pressed = { x: e.clientX, y: e.clientY }));
canvas.addEventListener("pointerup", (e) => {
  // Dragging turns the camera; only a still click acts.
  if (!started || moved(e)) return;
  if (e.button === 2) select.placing = null;
  else if (e.button === 0) {
    const tile = stage.tileUnder(e.clientX, e.clientY, !select.placing);
    select.hover = tile;
    if (tile !== null && select.placing) {
      if (G.build(game, tile, select.placing)) {
        sound.build();
        if (!e.shiftKey || game.bricks < BUILDINGS[select.placing].cost) select.placing = null;
      }
    } else select.picked = tile;
  }
  refresh();
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("resize", () => stage?.resize());
addEventListener("keydown", (e) => {
  if (!started || modal.open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === "Space") {
    e.preventDefault();
    speed = speed ? 0 : 1;
  } else if (e.key === "Escape") Object.assign(select, { placing: null, picked: null });
  else if (["1", "2", "3"].includes(e.key)) speed = Number(e.key);
  else return;
  refresh();
});

const button = (
  action: string,
  value: string | number,
  label: string,
  state: { on?: boolean; off?: boolean; title?: string } = {},
) =>
  `<button data-do="${action}" data-value="${value}" ${state.on === undefined ? "" : `aria-pressed="${state.on}"`} ${state.off ? "disabled" : ""} title="${state.title ?? ""}">${label}</button>`;
const meter = (value: number, colour: string) =>
  `<span class="meter"><i style="width:${Math.min(100, value)}%;background:${colour}"></i></span>`;
const icon = (path: string, colour: string) =>
  `<svg viewBox="0 0 24 24" fill="${colour}" stroke="#2a1f2d" stroke-width="2" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const ICONS = {
  water: icon('<path d="M12 2c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z"/>', "#4fb3ae"),
  bricks: icon('<path d="M7 4h10v7H7zM2 12h9v8H2zM13 12h9v8h-9z"/>', "#b8534a"),
  food: icon(
    '<path d="M12 22V8M12 13c-5 0-6-3-6-6 4 0 6 2 6 6zM12 17c5 0 6-3 6-6-4 0-6 2-6 6zM12 8c-2-2-2-4 0-6 2 2 2 4 0 6z"/>',
    "#8aa84f",
  ),
  people: icon('<path d="M2 9l10-6 10 6c-6 2-14 2-20 0zM7 11h10l2 10H5z"/>', "#d9a24a"),
};

/** Only touch the page when the text changed, so a held button isn't replaced under the pointer. */
const shown = new Map<string, string>();
function show(id: string, html: string): void {
  if (shown.get(id) === html) return;
  shown.set(id, html);
  const focused = document.activeElement as HTMLElement | null;
  const { do: action, value } = focused?.dataset ?? {};
  el(id).innerHTML = html;
  if (action) el(id).querySelector<HTMLElement>(`[data-do="${action}"][data-value="${value}"]`)?.focus();
}

function refresh(): void {
  const g = game;
  const everyone = g.people + g.sick;
  show(
    "stocks",
    `<span>Day ${G.dayOf(g) + 1} <small>${String(g.hour % 24).padStart(2, "0")}:00</small></span>
     <span class="${g.water < 80 ? "bad" : ""}">${ICONS.water}Water ${Math.floor(g.water)} <small>−${G.waterPerHour(g).toFixed(1)}/h</small></span>
     <span>${ICONS.bricks}Bricks ${Math.floor(g.bricks)}</span>
     <span class="${g.food < 15 ? "bad" : ""}">${ICONS.food}Food ${Math.floor(g.food)}</span>
     <span>${ICONS.people}People ${everyone} <small>${G.idle(g)} free, ${g.sick ? `<b class="bad">${g.sick} sick</b>, ` : ""}<b class="${G.beds(g) < everyone ? "bad" : ""}">${G.beds(g)} beds</b></small></span>
     <span>Hope ${meter(g.hope, "#8a5aa6")}</span>
     <span>Promise ${meter(g.promise, "#35a39c")}</span>
     <span>Scorch ${meter(g.scorch, "#c9473b")}</span>`,
  );
  const { needed, text } = VOWS[g.vow.kind];
  const progress =
    needed > 2 || g.vow.kind === "raiseWalls" ? ` (${Math.min(needed, g.vow.progress)}/${needed})` : "";
  show(
    "vow",
    `<p><b>${g.vow.progress >= needed ? "Vow kept so far" : "Today's vow"}</b><br>${text}${progress}</p>${g.relics.map((r) => `<span class="relic" title="${RELICS[r].text}">${RELICS[r].name}</span>`).join("")}`,
  );
  const fresh = g.log.filter((l) => g.hour - l.hour < 7).slice(0, 4);
  show("news", fresh.map((l) => `<p class="${l.tone}">${l.text}</p>`).join(""));
  const home = G.homeHeat(g);
  show(
    "tower",
    `<div id="dial" title="Where today's gale comes from, in red, and the next two days"><i></i><i></i><i></i></div>
     <h2>Cooling Tower</h2>
     <p>Homes <b class="${home > G.HARM_ABOVE ? "bad" : "good"}">${home.toFixed(0)}°</b> </p>
     <p>Mist ${[0, 1, 2, 3].map((p) => button("pressure", p, String(p), { on: g.pressure === p, title: "More mist uses more Water" })).join(" ")}</p>
     <p>${button("bore", "", g.seizedFor ? `Seized, ${g.seizedFor} h` : "Full Bore", { on: g.fullBore, off: g.seizedFor > 0, title: "Cools the whole pan at once, but clogs the pump with salt" })}</p><p>Salt in pump ${meter(g.clog, "#d99a2b")}</p>
     <p>${button("offer", "", `Offer ${G.OFFERING_COST} Water`, { off: g.water <= G.OFFERING_COST, title: `Adds ${G.OFFERING_PROMISE}% Promise` })}</p>`,
  );
  show("info", info(g));
  show(
    "bar",
    g.unlocked
      .map((k) =>
        button(
          "place",
          k,
          `<img src="cards/${k}.png" alt="">${BUILDINGS[k].name} <small>${BUILDINGS[k].cost}</small>`,
          {
            on: select.placing === k,
            off: g.bricks < BUILDINGS[k].cost,
            title: BUILDINGS[k].text,
          },
        ),
      )
      .join(""),
  );
  show(
    "clock",
    `${["Pause", "1×", "2×", "3×"].map((label, i) => button("speed", i, label, { on: speed === i })).join("")}${button("mute", "", sound.muted ? "Unmute" : "Mute")}`,
  );
  if (!started) return;
  if (g.outcome !== "playing" && !ended) {
    ended = true;
    speed = 0;
    if (g.outcome === "won") sound.won();
    else sound.lost();
    openModal(
      `<h2>${g.outcome === "won" ? "The parish endures" : "The parish falls"}</h2><p>${g.reason}</p><p>Day ${G.dayOf(g) + 1}, ${everyone} people, ${g.relics.length} relics. Seed ${g.seed}.</p>${button("restart", "", "New parish")}`,
    );
  } else if (g.draft && !modal.open) {
    openModal(
      `<h2>Dawn of day ${G.dayOf(g) + 1}</h2><div class="cards">${g.draft.map(cardButton).join("")}</div>`,
    );
  }
}
function openModal(html: string): void {
  modal.innerHTML = html;
  modal.showModal();
}
function cardButton(card: Card, i: number): string {
  if (card.kind === "building") {
    const b = BUILDINGS[card.building];
    return button(
      "card",
      i,
      `<img src="cards/${card.building}.png" alt=""><strong>${b.name}</strong>${b.text}`,
    );
  }
  const { name, text } = CARD_TEXT[card.kind === "edict" ? card.edict : card.gift];
  return button(
    "card",
    i,
    `<span class="seal ${card.kind}" aria-hidden="true">${card.kind === "edict" ? "§" : "+"}</span><strong>${name}</strong>${text}`,
  );
}

function info(g: G.Game): string {
  const id = select.placing ? select.hover : (select.picked ?? select.hover);
  if (id === null) {
    return select.placing
      ? `<h2>${BUILDINGS[select.placing].name}</h2><p>${BUILDINGS[select.placing].text}</p><p>Choose a tile. Its shadow shows before you build.</p>`
      : `<h2>The pan</h2><p>Teal ground is cool. Red ground harms people.</p><p><small>Drag to turn the view, scroll to zoom, Space to pause.</small></p>${button("quality", "", quality === "low" ? "Use full graphics" : "Use simple graphics")}`;
  }
  const tile = TILES[id]!;
  if (tile.dune !== null && !g.dunes[tile.dune]!.open) {
    const dune = g.dunes[tile.dune]!;
    return `<h2>Crusted dune</h2><p>${dune.dug > 0 ? `${Math.floor(dune.dug * 100)}% dug. ` : ""}Something is buried here. ${G.DIG_WORKERS} people need 12 hours.</p>${G.canDig(g, tile.dune) ? button("dig", tile.dune, g.digging === tile.dune ? "Stop digging" : "Dig here", { on: g.digging === tile.dune }) : "<p>Open the dune in front first.</p>"}`;
  }
  const goal = G.targets(g)[id]!;
  const heat = `<p><b class="${g.temperature[id]! > G.HARM_ABOVE ? "bad" : "good"}">${g.temperature[id]!.toFixed(0)}°</b> now, ${goal.toFixed(0)}° soon</p>`;
  const b = g.buildings[id];
  if (b) {
    const type = BUILDINGS[b.kind];
    return `<h2>${type.name}</h2>${heat}<p>${type.text}</p>${b.damage ? '<p class="bad">Damaged by a Husk</p>' : ""}${type.workers ? `<p>${b.staff} of ${type.workers} workers</p>${button("open", id, b.open ? "Close" : "Open")} ` : ""}${button("demolish", id, "Demolish")}`;
  }
  if (select.placing) {
    const before = G.targets(g);
    const cooled = G.targets(g, { tile: id, kind: select.placing }).filter(
      (t, i) => i !== id && before[i]! - t > 1,
    ).length;
    return `<h2>${BUILDINGS[select.placing].name}</h2><p>${BUILDINGS[select.placing].text}</p>${heat}<p>Cools <b class="good">${cooled}</b> other tiles right now</p>`;
  }
  return `<h2>Open ground</h2>${heat}`;
}

/** Points the dial's needles at the gales as the camera sees them. */
function turnDial(): void {
  const turn = stage.controls.getAzimuthalAngle();
  el("dial")
    .querySelectorAll("i")
    .forEach((needle, i) => (needle.style.transform = `rotate(${game.gales[i]!.from + turn}rad)`));
}

function sing(before: G.Game["log"][number] | undefined, dawn: boolean): void {
  if (dawn) sound.bell();
  const latest = game.log[0];
  if (!latest || latest === before || dawn) return;
  if (latest.tone === "good") sound.good();
  if (latest.tone === "bad") sound.bad();
}

let last = performance.now();
function frame(now: number): void {
  // A hidden tab hands back one huge gap; the parish shouldn't live through it.
  const passed = Math.min(200, now - last);
  last = now;
  const live = started && !modal.open ? speed : 0;
  if (live > 0) {
    elapsed += passed * live;
    let stepped = false;
    while (elapsed >= MS_PER_HOUR) {
      elapsed -= MS_PER_HOUR;
      const before = game.log[0];
      G.step(game);
      sing(before, game.hour % 24 === 0);
      stepped = true;
    }
    if (stepped) refresh();
  }
  sound.gale(started ? game.gales[0]!.strength : 4, now);
  stage.update(game, select, dayHour(game, elapsed / MS_PER_HOUR), now, passed / 1000, started ? live : 1);
  if (started) turnDial();
  requestAnimationFrame(frame);
}

/** The title shows a settled parish, so the first thing seen is the town rather than bare salt. */
function showcase(): G.Game {
  const g = G.newGame(3);
  g.draft = null;
  g.bricks = 9999;
  g.hour = 29;
  g.unlocked = Object.keys(BUILDINGS) as BuildingKind[];
  const plan: [number, BuildingKind[]][] = [
    [1, ["garden", "duct", "cistern", "garden", "duct", "infirmary"]],
    [2, ["dormitory", "chapel", "brickworks", "garden", "dormitory", "cistern", "lookout", "dormitory"]],
    [3, ["dormitory", "screen", "screen", "brickworks", "screen", "dormitory", "screen", "garden", "screen"]],
  ];
  for (const [ring, kinds] of plan) {
    const tiles = TILES.filter((t) => t.ring === ring);
    kinds.forEach((kind, i) => G.build(g, tiles[Math.floor((i * tiles.length) / kinds.length)]!.id, kind));
  }
  return g;
}

async function open(): Promise<void> {
  const models = await loadModels(
    quality,
    (done) => (el("loaded").textContent = `${Math.round(done * 100)}%`),
  );
  stage = new Stage(canvas, models, quality);
  const chosen = game;
  game = showcase();
  stage.reset(game);
  stage.controls.autoRotate = true;
  stage.controls.autoRotateSpeed = 0.6;
  el("loading").hidden = true;
  const begin = el("begin") as HTMLButtonElement;
  begin.hidden = false;
  begin.focus();
  begin.addEventListener("click", () => {
    sound.start();
    sound.bell();
    game = chosen;
    started = true;
    stage.controls.autoRotate = false;
    stage.controls.reset();
    stage.controls.target.set(0, 0.5, 0.5);
    stage.reset(game);
    el("title").hidden = true;
    el("game").hidden = false;
    refresh();
  });
  last = performance.now();
  requestAnimationFrame(frame);
}
open().catch((error: unknown) => {
  el("loading").textContent = "The game couldn't start. It needs a browser with WebGL 2.";
  console.error(error);
});
