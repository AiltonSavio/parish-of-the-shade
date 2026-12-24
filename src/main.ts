import { BUILDINGS, CARD_TEXT, type BuildingKind, type Card } from "./sim/content.ts";
import { TILES } from "./sim/grid.ts";
import * as G from "./sim/game.ts";
import { Renderer, type Selection } from "./view/draw.ts";

const el = (id: string) => document.getElementById(id)!;
const canvas = el("pan") as HTMLCanvasElement;
const modal = el("modal") as HTMLDialogElement;
const renderer = new Renderer(canvas);
const MS_PER_HOUR = 1300;

const seedFrom = () =>
  Number(new URLSearchParams(location.search).get("seed")) || Math.floor(Math.random() * 1e6) + 1;
let game = G.newGame(seedFrom());
let speed = 0;
let elapsed = 0;
let ended = false;
const select: Selection = { hover: null, picked: null, placing: null };

const actions: Record<string, (value: string) => void> = {
  speed: (v) => (speed = Number(v)),
  place: (v) => (select.placing = select.placing === v ? null : (v as BuildingKind)),
  pressure: (v) => G.setPressure(game, Number(v) as G.Pressure),
  bore: () => G.setFullBore(game, !game.fullBore),
  offer: () => G.offerWater(game),
  dig: (v) => G.dig(game, Number(v)),
  open: (v) => G.toggleOpen(game, Number(v)),
  demolish: (v) => G.demolish(game, Number(v)),
  card: (v) => {
    G.pickCard(game, Number(v));
    modal.close();
  },
  restart: () => {
    game = G.newGame(Math.floor(Math.random() * 1e6) + 1);
    Object.assign(select, { hover: null, picked: null, placing: null });
    speed = 0;
    ended = false;
    modal.close();
  },
};
document.addEventListener("click", (e) => {
  const button = (e.target as Element).closest<HTMLButtonElement>("button[data-do]");
  if (!button) return;
  actions[button.dataset.do!]?.(button.dataset.value ?? "");
  refresh();
});
modal.addEventListener("cancel", (e) => e.preventDefault());

canvas.addEventListener("pointermove", (e) => {
  const next = renderer.tileUnder(e.clientX, e.clientY)?.id ?? null;
  if (next === select.hover) return;
  select.hover = next;
  refresh();
});
canvas.addEventListener("pointerdown", (e) => {
  if (e.button === 2) select.placing = null;
  else {
    const tile = renderer.tileUnder(e.clientX, e.clientY)?.id ?? null;
    if (tile !== null && select.placing && G.build(game, tile, select.placing)) {
      if (!e.shiftKey) select.placing = null;
    }
    select.picked = tile;
  }
  refresh();
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("resize", () => renderer.resize());
addEventListener("keydown", (e) => {
  if (modal.open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === "Space") {
    e.preventDefault();
    speed = speed ? 0 : 1;
  } else if (e.key === "Escape") select.placing = null;
  else if ("123".includes(e.key)) speed = Number(e.key);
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
const compass = (from: number) =>
  ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"][
    Math.round(from / (Math.PI / 4)) % 8
  ]!;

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
    `<b>Day ${G.dayOf(g) + 1}, ${String(g.hour % 24).padStart(2, "0")}:00</b>
     <span>Water <b class="${g.water < 80 ? "bad" : ""}">${Math.floor(g.water)}</b> (−${G.waterPerHour(g).toFixed(1)}/h)</span>
     <span>Bricks <b>${Math.floor(g.bricks)}</b></span>
     <span>Food <b class="${g.food < 15 ? "bad" : ""}">${Math.floor(g.food)}</b></span>
     <span>People <b>${g.people}</b> (${G.idle(g)} idle${g.sick ? `, <span class="bad">${g.sick} sick</span>` : ""}), beds <b class="${G.beds(g) < everyone ? "bad" : ""}">${G.beds(g)}</b></span>
     <span>Hope ${meter(g.hope, "#7a5a9c")}</span>
     <span class="gap"></span>
     <span>Promise ${meter(g.promise, "#2f7f86")} ${Math.floor(g.promise)}%</span>
     <span>Scorch ${meter(g.scorch, "#b8433b")} ${Math.floor(g.scorch)}%</span>`,
  );
  const home = G.homeHeat(g);
  show(
    "tower",
    `<h2>Cooling Tower</h2>
     <p>Pressure ${[0, 1, 2, 3].map((p) => button("pressure", p, String(p), { on: g.pressure === p })).join(" ")}</p>
     <p>${button("bore", "", g.fullBore ? "Stop Full Bore" : "Full Bore", { on: g.fullBore, off: g.seizedFor > 0, title: "Cools the whole pan, but clogs the pump" })}
     Clog ${meter(g.clog, "#d9924a")}</p>
     ${g.seizedFor > 0 ? `<p class="bad">Pump seized for ${g.seizedFor} h</p>` : ""}
     <p>${button("offer", "", `Offer ${G.OFFERING_COST} Water`, { off: g.water <= G.OFFERING_COST, title: `+${G.OFFERING_PROMISE}% Promise` })}</p>
     <p>Homes are at <b class="${home > G.HARM_ABOVE ? "bad" : "good"}">${home.toFixed(0)}°</b>. Above ${G.HARM_ABOVE}° harms people.</p>
     <p>Gale from the <b>${compass(g.gales[0]!.from)}</b>. Next: ${g.gales
       .slice(1)
       .map((w) => compass(w.from))
       .join(", then ")}.</p>`,
  );
  show("info", info(g));
  show(
    "bar",
    `${g.unlocked.map((k) => button("place", k, `${BUILDINGS[k].name} · ${BUILDINGS[k].cost}`, { on: select.placing === k, off: g.bricks < BUILDINGS[k].cost, title: BUILDINGS[k].text })).join("")}
     <span class="gap"></span>
     ${["Pause", "1×", "2×", "3×"].map((label, i) => button("speed", i, label, { on: speed === i })).join("")}`,
  );
  if (g.outcome !== "playing" && !ended) {
    ended = true;
    openModal(
      `<h2>${g.outcome === "won" ? "The parish endures" : "The parish falls"}</h2><p>${g.reason}</p><p>Day ${G.dayOf(g) + 1} · seed ${g.seed}</p>${button("restart", "", "New parish")}`,
    );
  } else if (g.draft && !modal.open) {
    openModal(
      `<h2>Dawn of day ${G.dayOf(g) + 1}: choose one</h2><div class="cards">${g.draft.map(cardButton).join("")}</div>`,
    );
  }
}
function openModal(html: string): void {
  modal.innerHTML = html;
  modal.showModal();
}
function cardButton(card: Card, i: number): string {
  const { name, text } =
    card.kind === "building"
      ? { name: `${BUILDINGS[card.building].name} (building)`, text: BUILDINGS[card.building].text }
      : CARD_TEXT[card.kind === "edict" ? card.edict : card.gift];
  return button("card", i, `<strong>${name}</strong>${text}`);
}

function info(g: G.Game): string {
  const id = select.placing ? select.hover : (select.picked ?? select.hover);
  if (id === null)
    return `<h2>The pan</h2><p>Point at a tile to read it. Pick a building below, then click a tile. Blue ground is in shadow.</p>`;
  const tile = TILES[id]!;
  if (tile.dune !== null && !g.dunes[tile.dune]!.open) {
    const dune = g.dunes[tile.dune]!;
    return `<h2>Crusted dune</h2><p>${Math.floor(dune.dug * 100)}% dug. Takes ${G.DIG_WORKERS} people about 12 hours.</p>${G.canDig(g, tile.dune) ? button("dig", tile.dune, g.digging === tile.dune ? "Stop digging" : "Dig here", { on: g.digging === tile.dune }) : "<p>Open the dune in front first.</p>"}`;
  }
  const goal = G.targets(g)[id]!;
  const b = g.buildings[id];
  const heat = `<p>Now <b class="${g.temperature[id]! > G.HARM_ABOVE ? "bad" : "good"}">${g.temperature[id]!.toFixed(0)}°</b>, heading to ${goal.toFixed(0)}°</p>`;
  if (b)
    return `<h2>${BUILDINGS[b.kind].name}</h2>${heat}${BUILDINGS[b.kind].workers ? `<p>${b.staff} of ${BUILDINGS[b.kind].workers} workers</p>${button("open", id, b.open ? "Close" : "Open")}` : ""} ${button("demolish", id, "Demolish")}<p>${BUILDINGS[b.kind].text}</p>`;
  if (select.placing) {
    const after = G.targets(g, { tile: id, kind: select.placing });
    const before = G.targets(g);
    const cooled = after.filter((t, i) => i !== id && before[i]! - t > 1).length;
    return `<h2>${BUILDINGS[select.placing].name}</h2>${heat}<p>Cools <b class="good">${cooled}</b> other tiles right now.</p><p>${BUILDINGS[select.placing].text}</p>`;
  }
  return `<h2>Open ground, ring ${tile.ring}</h2>${heat}${
    g.log.length
      ? `<ul>${g.log
          .slice(0, 3)
          .map((l) => `<li>${l.text}</li>`)
          .join("")}</ul>`
      : ""
  }`;
}

let last = performance.now();
function frame(now: number): void {
  // A hidden tab hands back one huge gap; the parish shouldn't live through it.
  const passed = Math.min(200, now - last);
  last = now;
  if (speed > 0 && !modal.open) {
    elapsed += passed * speed;
    let moved = false;
    while (elapsed >= MS_PER_HOUR) {
      elapsed -= MS_PER_HOUR;
      G.step(game);
      moved = true;
    }
    if (moved) refresh();
  }
  renderer.draw(game, select, now);
  requestAnimationFrame(frame);
}
refresh();
requestAnimationFrame(frame);
