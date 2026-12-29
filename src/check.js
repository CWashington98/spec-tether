import { scenarios, pendingIds } from "./specs.js";
import { links } from "./links.js";

export function inspect(files, change) {
  const pending = pendingIds(files, change);
  const specs = scenarios(files, change);
  const bindings = new Map();
  const stats = {
    scenarios: specs.size,
    linkedScenarios: 0,
    oracles: 0,
    unresolvedOracles: 0,
    documentLinks: 0,
  };
  for (const [path, source] of files) {
    if (
      !/\.[cm]?[jt]sx?$/.test(path) ||
      !/oracleProperty|\[.+:.+\]/.test(source)
    )
      continue;
    const found = links(path, source);
    stats.oracles += found.oracles;
    stats.unresolvedOracles += found.unresolved;
    for (const link of found.records) {
      if (!bindings.has(link.id)) bindings.set(link.id, []);
      bindings.get(link.id).push(link);
      if (link.kind === "document") stats.documentLinks++;
    }
  }
  for (const key of specs.keys())
    if (bindings.has(key)) stats.linkedScenarios++;
  const authority = (id) =>
    id.startsWith("openspec/") ? files.get(id) : specs.get(id);
  stats.pendingReferences = [...bindings.keys()].filter(
    (id) => !specs.has(id) && pending.has(id),
  ).length;
  return { pending, scenarios: specs, bindings, stats, authority };
}

export function compare(base, head) {
  const findings = [];
  const ids = new Set([
    ...head.scenarios.keys(),
    ...base.scenarios.keys(),
    ...head.bindings.keys(),
    ...base.bindings.keys(),
  ]);
  for (const id of [...ids].sort()) {
    const old = base.bindings.get(id) || [],
      current = head.bindings.get(id) || [];
    const previous = base.authority(id),
      value = head.authority(id);
    const report = (code, link) =>
      findings.push({
        code,
        id,
        ...(link ? { path: link.path, line: link.line } : {}),
      });
    if (value === undefined) {
      if (!current.length && previous !== undefined) report("removed");
      if (
        current.length &&
        (previous !== undefined ||
          (!head.pending.has(id) && (!old.length || base.pending.has(id))))
      )
        report("dangling", current[0]);
    } else if (!current.length) {
      if (old.length) report("lost-link", old[0]);
      else if (value !== previous && head.scenarios.has(id)) report("unlinked");
    } else if (previous !== undefined && previous !== value) {
      for (const link of current) {
        if (old.some((x) => x.body === link.body)) report("stale", link);
      }
    }
  }
  return findings;
}
