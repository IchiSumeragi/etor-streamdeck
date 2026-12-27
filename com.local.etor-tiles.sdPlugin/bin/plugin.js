// Shows values from YiHuo ETor on Stream Deck keys.
// ETor must be running with --remote-debugging-port=9333.
const { execFile } = require("node:child_process");
const path = require("node:path");
const PORT = 9333;
const EXE = path.join(process.env.LOCALAPPDATA, "Programs", "etor", "易火-ETor.exe");
const PREFIX = "com.local.etor-tiles.";
// Optional currency icon: put your own square PNG at imgs/fe.png. Without it, tiles show "FE" as text.
const ICON_FILE = path.join(__dirname, "..", "imgs", "fe.png");
const ICON = require("node:fs").existsSync(ICON_FILE)
  ? "data:image/png;base64," + require("node:fs").readFileSync(ICON_FILE).toString("base64")
  : null;
const NUM = "(-?[\\d,]+(?:\\.\\d+)?)";

// "open": the port answers. "noport": ETor runs without it. "closed": not running.
async function etorState() {
  try {
    await fetch(`http://127.0.0.1:${PORT}/json`, { signal: AbortSignal.timeout(1000) });
    return "open";
  } catch {
    return new Promise((resolve) => {
      execFile("tasklist", ["/FI", `IMAGENAME eq ${path.basename(EXE)}`, "/NH"], { windowsHide: true },
        (err, out) => resolve(!err && out.includes("ETor.exe") ? "noport" : "closed"));
    });
  }
}

// ETor requires administrator rights, so go through Start-Process to get the Windows prompt.
function startEtor() {
  execFile("powershell.exe", ["-NoProfile", "-Command",
    `Start-Process -FilePath $env:ETOR_EXE -ArgumentList '--remote-debugging-port=${PORT}'`],
    { windowsHide: true, env: { ...process.env, ETOR_EXE: EXE } }, () => {});
}

// ETor shows this warning banner while it is not tracking the game.
const isTracking = (text) => !text.includes("Close the game and launcher completely");

// Shared look for the redesigned tiles: rounded dark key.
const label = (x, y, size, color, s, anchor = "middle") =>
  `<text x="${x}" y="${y}" font-family="Arial" font-size="${size}" font-weight="bold" fill="${color}" text-anchor="${anchor}">${s}</text>`;
const card = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144"><rect width="144" height="144" rx="18" fill="#0f1420"/>` +
  `${body}</svg>`;

// ETor name, a status light, and one or two words saying what the light means.
function drawLaunch(state, tracking) {
  const green = "#34d399", red = "#f87171", grey = "#8b95a7", amber = "#fbbf24";
  const [color, first, second] = state === "closed" ? [amber, "Press to start"]
    : state === "noport" ? [red, "Close ETor", "first"]
    : tracking === false ? [red, "Not tracking"]
    : tracking ? [green, "Tracking"]
    : [grey, "Unknown"];
  const words = second
    ? label(72, 115, 19, color, first) + label(72, 136, 19, color, second)
    : label(72, 124, 19, color, first);
  return "data:image/svg+xml," + encodeURIComponent(card(
    label(72, 48, 32, "#f8fafc", "ETor") + `<circle cx="72" cy="80" r="13" fill="${color}"/>` + words));
}
async function readPageText() {
  const res = await fetch(`http://127.0.0.1:${PORT}/json`, { signal: AbortSignal.timeout(2000) });
  const pages = (await res.json()).filter((p) => p.type === "page" && p.url.startsWith("https://etor"));
  for (const page of pages) {
    const text = await new Promise((resolve, reject) => {
      const ws = new WebSocket(page.webSocketDebuggerUrl);
      const done = (fn, value) => { clearTimeout(timer); ws.close(); fn(value); };
      const timer = setTimeout(() => done(reject, new Error("timeout")), 3000);
      ws.onopen = () => ws.send(JSON.stringify({
        id: 1, method: "Runtime.evaluate",
        params: { expression: "document.body.innerText", returnByValue: true },
      }));
      ws.onmessage = (e) => done(resolve, JSON.parse(e.data).result?.result?.value ?? "");
      ws.onerror = () => done(reject, new Error("socket error"));
    });
    if (text.includes("Inventory Value")) return text.replace(/\r/g, "");
  }
  return null;
}

function parse(text) {
  const toNumber = (s) => Number(s.replace(/,/g, ""));
  const get = (pattern) => {
    const m = text.match(new RegExp(pattern));
    return m ? toNumber(m[1]) : null;
  };
  // The app can show rates per minute or per hour; the tiles always show per hour.
  const hourly = (pattern) => {
    const m = text.match(new RegExp(pattern));
    return m ? toNumber(m[1]) * (m[2] === "Minute" ? 60 : 1) : null;
  };
  const word = (pattern) => text.match(new RegExp(pattern))?.[1] ?? null;
  return {
    inMap: word(`In-Map Duration\\n([\\d:]+)`),
    total: word(`Total Duration\\n([\\d:]+)`),
    maps: get(`Map Count\\n${NUM}`),
    inventory: get(`Inventory Value\\n${NUM}`),
    revenue: get(`Total Revenue \\(Net\\)\\n${NUM}`),
    rate: hourly(`Earnings per (?:Minute|Hour)\\n${NUM}\\nFE/(Minute|Hour)`),
    actual: hourly(`\\nActual\\n${NUM} FE/(Minute|Hour)`),
    // The loot panel shows whichever map is selected in the app's Map Log.
    loot: get(`\\nLoot\\n${NUM}\\nFE\\nCost\\n`),
    cost: get(`\\nLoot\\n[-\\d.,]+\\nFE\\nCost\\n${NUM}\\nFE`),
  };
}

const fmt = (v) => (v === null || v === undefined ? "--" : v.toLocaleString("en-US", { maximumFractionDigits: Math.abs(v) < 100 ? 1 : 0 }));

function draw(kind, values, status) {
  if (values && kind === "session") {
    const row = (y, name, v, color) => label(12, y, 15, "#8b95a7", name, "start") + label(132, y, String(v).length > 5 ? 23 : 28, color, v, "end");
    let rows = row(42, "Map", values.inMap ?? "--", "#f8fafc") + row(84, "Total", values.total ?? "--", "#f8fafc") +
      row(126, "Runs", fmt(values.maps), "#60a5fa");
    if (status) rows += `<circle cx="132" cy="12" r="6" fill="#f87171"/>`;
    return "data:image/svg+xml," + encodeURIComponent(card(rows));
  }
  if (!values) {
    return "data:image/svg+xml," + encodeURIComponent(card(
      label(72, 68, 30, "#8b95a7", "ETor") + label(72, 104, 26, "#f87171", status)));
  }
  const grey = "#8b95a7", gold = "#fbbf24", green = "#34d399", red = "#f87171", white = "#f8fafc";
  const icon = (x, y, size) => `<image href="${ICON}" x="${x}" y="${y}" width="${size}" height="${size}"/>`;
  // Shrink long numbers so they stay inside the key.
  const num = (y, size, color, v) => label(72, y, Math.min(size, Math.floor(230 / fmt(v).length)), color, fmt(v));
  const single = (name, color, v) => label(72, 32, 18, grey, name) + num(84, 48, color, v) + (ICON ? icon(50, 94, 44) : label(72, 124, 20, grey, "FE"));
  const pair = (name, color, v, name2, color2, v2) =>
    (ICON ? icon(10, 8, 30) + label(44, 30, 16, grey, name, "start") : label(72, 30, 16, grey, name)) + num(72, 36, color, v) +
    `<rect x="14" y="86" width="116" height="1" fill="#273044"/>` +
    label(72, 108, 16, grey, name2) + num(137, 30, color2, v2);
  let body = {
    inventory: () => single("Inventory", gold, values.inventory),
    revenue: () => single("Revenue", white, values.revenue),
    rate: () => pair("per hour", gold, values.rate, "Real", white, values.actual),
    map: () => pair("Map loot", green, values.loot, "Cost", red, values.cost),
  }[kind]();
  // A dot means these are the last values read, not live ones.
  if (status) body += `<circle cx="132" cy="12" r="6" fill="${red}"/>`;
  return "data:image/svg+xml," + encodeURIComponent(card(body));
}
function run(args) {
  const arg = (name) => args[args.indexOf(name) + 1];
  const keys = new Map(); // context -> { kind, image }
  const deck = new WebSocket(`ws://127.0.0.1:${arg("-port")}`);
  let values = null, status = "waiting", busy = false, state = "closed", tracking = null; // null: unknown

  const render = () => {
    for (const [context, key] of keys) {
      const image = key.kind === "launch" ? drawLaunch(state, tracking) : draw(key.kind, values, status);
      if (image === key.image) continue;
      key.image = image;
      deck.send(JSON.stringify({ event: "setImage", context, payload: { image } }));
    }
  };
  const poll = async () => {
    if (busy || keys.size === 0) return;
    busy = true;
    state = await etorState();
    try {
      const text = await readPageText();
      if (text) { values = parse(text); tracking = isTracking(text); status = ""; }
      else status = "open Overview";
    } catch {
      values = null;
      status = "offline";
      tracking = null;
    }
    busy = false;
    render();
  };

  deck.onopen = () => {
    deck.send(JSON.stringify({ event: arg("-registerEvent"), uuid: arg("-pluginUUID") }));
    setInterval(poll, 2000);
  };
  deck.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.event === "willAppear") { keys.set(msg.context, { kind: msg.action.replace(PREFIX, "") }); render(); poll(); }
    if (msg.event === "willDisappear") keys.delete(msg.context);
    if (msg.event === "keyDown") {
      if (msg.action === PREFIX + "launch") {
        etorState().then((s) => { state = s; if (s === "closed") startEtor(); render(); });
      } else poll();
    }
  };
  deck.onclose = () => process.exit(0);
}

if (process.argv.includes("-port")) run(process.argv);
module.exports = { readPageText, parse, etorState, drawLaunch, isTracking, draw };
