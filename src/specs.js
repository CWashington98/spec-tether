function slug(text) {
  const id = text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
  if (!id) throw Error("Empty OpenSpec identifier: " + text);
  return id;
}

// Keep fenced examples in the fingerprint, but ignore their headings.
function parse(text, path, delta) {
  const requirements = new Map();
  let section = delta ? null : "ADDED",
    req,
    body,
    fence;
  for (const line of text.replaceAll("\r\n", "\n").split("\n")) {
    if (fence) {
      if (
        line.trim().startsWith(fence) &&
        !line.trim().slice(fence.length).replaceAll(fence[0], "")
      )
        fence = null;
    } else {
      fence = line.match(/^ {0,3}(\x60{3,}|~{3,})/)?.[1];
      if (/^##\s/.test(line)) {
        section = delta
          ? line
              .match(
                /^## (ADDED|MODIFIED|REMOVED|RENAMED) Requirements\s*$/i,
              )?.[1]
              .toUpperCase()
          : "ADDED";
        if (section === "RENAMED")
          throw Error(
            path +
              ": RENAMED requires manual migration. Use REMOVED and ADDED for this check.",
          );
        req = body = null;
        continue;
      }
      const title = line.match(/^###\s+Requirement:\s*(.+)/i)?.[1];
      if (title) {
        if (!section) throw Error(path + ": unsupported delta section");
        const id = slug(title);
        if (requirements.has(id))
          throw Error(path + ": duplicate requirement " + id);
        req = { section, lines: [line], cases: new Map() };
        requirements.set(id, req);
        body = req.lines;
        continue;
      }
      const scenario = line.match(/^####\s+Scenario:\s*(.+)/i)?.[1];
      if (scenario && req) {
        const id = slug(scenario);
        if (req.cases.has(id)) throw Error(path + ": duplicate scenario " + id);
        body = [];
        req.cases.set(id, body);
      }
    }
    body?.push(line.trimEnd());
  }
  if (delta && !requirements.size)
    throw Error(path + ": no delta requirements found");
  return requirements;
}

export function scenarios(files, change) {
  const requirements = new Map();
  const prefix = "openspec/changes/" + change + "/specs/";
  let applied = false;
  for (const root of ["openspec/specs/", ...(change ? [prefix] : [])]) {
    for (const [path, text] of files) {
      if (!path.startsWith(root) || !path.endsWith("/spec.md")) continue;
      const delta = root === prefix;
      if (delta) applied = true;
      const capability = path.slice(root.length, -8);
      for (const [id, req] of parse(text, path, delta)) {
        const key = capability + ":" + id;
        if (req.section === "REMOVED") requirements.delete(key);
        else requirements.set(key, req);
      }
    }
  }
  if (change && !applied) throw Error("No spec delta for " + change);
  const result = new Map();
  for (const [key, req] of requirements) {
    const promise = req.lines.join("\n").trim();
    if (!req.cases.size) result.set(key, promise);
    for (const [id, lines] of req.cases)
      result.set(key + "/" + id, promise + "\n" + lines.join("\n").trim());
  }
  return result;
}

// Other branches of work can supply a citation, never override living behavior.
export function pendingIds(files, change) {
  const ids = new Set();
  for (const [path, text] of files) {
    const match = path.match(
      /^openspec\/changes\/([^/]+)\/specs\/(.+)\/spec\.md$/,
    );
    if (!match || match[1] === "archive" || match[1] === change) continue;
    for (const [id, req] of parse(text, path, false)) {
      for (const name of req.cases.keys())
        ids.add(match[2] + ":" + id + "/" + name);
    }
  }
  return ids;
}
