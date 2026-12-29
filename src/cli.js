#!/usr/bin/env node
import { parseArgs } from "node:util";
import { inspect, compare } from "./check.js";
import { snapshot, affectedChanges } from "./git.js";

const usage =
  "spec-tether scan | check --base REF [--head HEAD] [--repo .] [--change ID] [--json]";
function run() {
  const string = { type: "string" },
    bool = { type: "boolean" };
  const { values: v, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      repo: string,
      head: string,
      base: string,
      change: string,
      json: bool,
      help: bool,
    },
  });
  if (v.help) return console.log(usage);
  const [command] = positionals;
  if (
    positionals.length !== 1 ||
    !["scan", "check"].includes(command) ||
    (command === "check") !== !!v.base
  )
    throw Error(usage);
  const read = (ref) => snapshot(v.repo || ".", ref);
  const head = read(v.head || "HEAD"),
    base = v.base && read(v.base);
  const changes = base ? affectedChanges(base.files, head.files) : [];
  if (!v.change && changes.length > 1)
    throw Error(
      "Check each change separately with --change: " + changes.join(", "),
    );
  const change = v.change || changes[0];
  const now = inspect(head.files, change);
  if (!now.stats.scenarios && !now.stats.documentLinks)
    throw Error("No OpenSpec scenarios or document links found");
  const earlier =
    base &&
    inspect(
      base.files,
      change &&
        [...base.files.keys()].some(
          (p) =>
            p.startsWith("openspec/changes/" + change + "/specs/") &&
            p.endsWith("/spec.md"),
        )
        ? change
        : undefined,
    );
  const findings = earlier ? compare(earlier, now) : [];
  const dangling = [...now.bindings.keys()].filter(
    (k) => now.authority(k) === undefined && !now.pending.has(k),
  );
  const unlinked = [...now.scenarios.keys()].filter(
    (k) => !now.bindings.has(k),
  );
  const report = {
    unlinked,
    base: base?.revision,
    head: head.revision,
    change,
    stats: now.stats,
    dangling,
    findings,
  };
  if (v.json) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(
      "Revision",
      head.revision,
      change ? "change " + change : "(living specs)",
    );
    console.log(now.stats);
    console.log("Unresolved references:", dangling.length);
    for (const f of findings)
      console.log(f.code, f.id, f.path ? f.path + ":" + f.line : "");
    console.log(
      command === "scan"
        ? "Inventory only"
        : findings.length + " new finding(s)",
      "· static links only, no tests executed",
    );
  }
  if (findings.length) process.exitCode = 1;
}
try {
  run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
