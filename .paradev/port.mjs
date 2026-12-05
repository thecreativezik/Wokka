#!/usr/bin/env node
// Gives each workspace its own pair of dev-server ports so parallel workspaces don't collide.
// The pair is base (web) and base + 1 (api). Reservations live in
// ~/.paradev/port-allocations.json, keyed by worktree path, storing the base port.
//   node .paradev/port.mjs get [web|api]  -> prints the port (reserves a pair if needed)
//   node .paradev/port.mjs release        -> frees this workspace's reservation
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const BASE = 3000;
const MAX = 3998;
const OFFSETS = { web: 0, api: 1 };
const home =
  process.env.SUPERSET_HOME_DIR ||
  process.env.PARADEV_HOME_DIR ||
  path.join(os.homedir(), ".paradev");
const file = path.join(home, "port-allocations.json");
const lock = `${file}.lock`;
const key = fs.realpathSync(process.env.SUPERSET_WORKSPACE_PATH || process.cwd());

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function withLock(fn) {
  fs.mkdirSync(home, { recursive: true });
  for (let i = 0; ; i++) {
    try {
      fs.mkdirSync(lock);
      break;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      // Break a stale lock left by a crashed process.
      try {
        if (Date.now() - fs.statSync(lock).mtimeMs > 10_000)
          fs.rmSync(lock, { recursive: true, force: true });
      } catch {}
      if (i > 200) throw new Error(`Timed out waiting for ${lock}`);
      await sleep(50);
    }
  }
  try {
    return await fn();
  } finally {
    fs.rmSync(lock, { recursive: true, force: true });
  }
}

function load() {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return {};
  }
}

function save(data) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`);
  fs.renameSync(tmp, file);
}

function isFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.listen(port, () => srv.close(() => resolve(true)));
  });
}

const [cmd, name = "web"] = process.argv.slice(2);

if (cmd === "get") {
  if (!(name in OFFSETS)) {
    console.error(`unknown port name "${name}"; use web or api`);
    process.exit(1);
  }
  const base = await withLock(async () => {
    const data = load();
    // Drop reservations for worktrees that no longer exist.
    for (const p of Object.keys(data)) if (!fs.existsSync(p)) delete data[p];
    // Keep only pair-aligned reservations (older single-port entries get a new pair).
    if (Number.isInteger(data[key]) && (data[key] - BASE) % 2 === 0) {
      save(data);
      return data[key];
    }
    delete data[key];
    const taken = new Set(Object.values(data));
    for (let p = BASE; p <= MAX; p += 2) {
      if (taken.has(p)) continue;
      if ((await isFree(p)) && (await isFree(p + 1))) {
        data[key] = p;
        save(data);
        return p;
      }
    }
    throw new Error(`No free port pair between ${BASE} and ${MAX + 1}`);
  });
  console.log(base + OFFSETS[name]);
} else if (cmd === "release") {
  await withLock(async () => {
    const data = load();
    delete data[key];
    save(data);
  });
} else {
  console.error("usage: node .paradev/port.mjs <get [web|api]|release>");
  process.exit(1);
}
