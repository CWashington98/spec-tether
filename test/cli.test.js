import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  readFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

test("real Git comparison catches a spec-only reversal and ignores uncommitted edits", (t) => {
  const repo = mkdtempSync(join(tmpdir(), "spec-tether-"));
  t.after(() => rmSync(repo, { recursive: true }));
  const git = (...args) => execFileSync("git", ["-C", repo, ...args]);
  const cli = (...args) =>
    spawnSync(
      process.execPath,
      ["src/cli.js", "--repo", repo, "--json", ...args],
      { encoding: "utf8" },
    );
  const commit = () => {
    git("add", ".");
    git(
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-qm",
      "fixture",
    );
  };
  git("init", "-q");
  for (const path of ["openspec", "src", "limit.oracle.test.ts"])
    cpSync(path === "openspec" ? path : "example/" + path, join(repo, path), {
      recursive: true,
    });
  commit();
  const scan = cli("scan");
  assert.equal(scan.status, 0, scan.stderr);
  assert.equal(JSON.parse(scan.stdout).stats.linkedScenarios, 1);
  const path = join(repo, "openspec/specs/access/spec.md");
  writeFileSync(
    path,
    readFileSync(path, "utf8").replace("grant entry", "deny entry"),
  );
  assert.equal(cli("check", "--base", "HEAD").status, 0);
  commit();
  const result = cli("check", "--base", "HEAD^");
  assert.equal(result.status, 1, result.stderr);
  assert.equal(JSON.parse(result.stdout).findings[0].code, "stale");
  assert.equal(cli("check", "--base", "nonexistent-ref").status, 2);
});
