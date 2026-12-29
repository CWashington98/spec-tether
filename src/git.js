import { execFileSync } from "node:child_process";

export function snapshot(repo, ref) {
  function git(args, input) {
    return execFileSync("git", ["-C", repo, ...args], {
      input,
      maxBuffer: 256 * 1024 * 1024,
    });
  }
  const revision = git([
    "rev-parse",
    "--verify",
    "--end-of-options",
    ref + "^{commit}",
  ])
    .toString()
    .trim();
  const entries = [];
  for (const line of git(["ls-tree", "-rz", revision]).toString().split("\0")) {
    const m = line.match(/^100\d+ blob ([0-9a-f]+)\t(.+)$/s);
    if (!m) continue;
    const [, hash, path] = m;
    if (
      /^openspec\/(?:specs|changes)\/.+\.md$/.test(path) ||
      /(?:^|[/.])(?:test|spec|oracle)(?:\.[^/]+)*\.[cm]?[jt]sx?$/.test(path)
    )
      entries.push({ hash, path });
  }
  const files = new Map();
  const raw = git(
    ["cat-file", "--batch"],
    entries.map((x) => x.hash + "\n").join(""),
  );
  let offset = 0;
  for (const { hash, path } of entries) {
    const newline = raw.indexOf(10, offset);
    const [oid, type, size] = raw.toString("utf8", offset, newline).split(" ");
    if (oid !== hash || type !== "blob")
      throw Error("Git blob missing for " + path);
    offset = newline + 1;
    files.set(path, raw.toString("utf8", offset, offset + Number(size)));
    offset += Number(size) + 1;
  }
  return { revision, files };
}

export function affectedChanges(base, head) {
  const changes = new Set();
  for (const [path, text] of head) {
    const id = path.match(
      /^openspec\/changes\/([^/]+)\/specs\/.+\/spec\.md$/,
    )?.[1];
    if (id && id !== "archive" && base.get(path) !== text) changes.add(id);
  }
  return [...changes];
}
