import test from "node:test";
import assert from "node:assert/strict";
import { inspect, compare } from "../src/check.js";

const path = "openspec/specs/store/limit/spec.md";
const key = "store/limit:accept-limit/at-five";
const file = "limit.oracle.ts";
const spec =
  "### Requirement: Accept limit\nAccept five.\n#### Scenario: At five\n- THEN accept 5";
const oracle = `const REF = 'openspec://${key}'
oracleProperty({ id:'limit', law: {authority: REF}, model: n=>n>=5 })`;
const fixture = { [path]: spec, [file]: oracle };
const read = (files, change) => inspect(new Map(Object.entries(files)), change);
const codes = (patch, before = fixture, change) =>
  compare(read(before), read({ ...before, ...patch }, change)).map(
    (x) => x.code,
  );

test("a spec reversal is stale until the linked law changes", () => {
  const change = { [path]: spec.replace("accept 5", "reject 5") };
  assert.deepEqual(codes(change), ["stale"]);
  assert.deepEqual(codes({ ...change, [file]: oracle + "\n// unrelated" }), [
    "stale",
  ]);
  assert.deepEqual(codes({ ...change, [file]: oracle.replace(">=", ">") }), []);
  assert.deepEqual(codes({}), []);
});
test("new scenarios, lost bindings, dangling references and existing debt", () => {
  assert.deepEqual(
    codes({ [path]: spec + "\n#### Scenario: Above\nThen allow" }),
    ["unlinked"],
  );
  assert.deepEqual(codes({ [file]: "" }), ["lost-link"]);
  assert.deepEqual(codes({ [path]: "" }), ["dangling"]);
  assert.deepEqual(codes({}, { [path]: spec }), []);
  assert.deepEqual(codes({ [path]: spec + " changed" }, { [path]: spec }), [
    "unlinked",
  ]);
});
test("literal Vitest title, nested capability and skipped case", () => {
  const before = {
    [path]: spec,
    "a.acceptance.test.tsx":
      "it(\x60[" + key + "] limit\x60,()=>expect(allowed(5)).toBe(true))",
  };
  assert.deepEqual(codes({ [path]: spec + " changed" }, before), ["stale"]);
  assert.deepEqual(
    codes(
      {
        "a.acceptance.test.tsx": before["a.acceptance.test.tsx"].replace(
          "it(",
          "it.skip(",
        ),
      },
      before,
    ),
    ["lost-link"],
  );
});
test("document citations through a template and a constant", () => {
  const doc = "openspec/changes/limits/design.md";
  const before = {
    [doc]: "Limit five",
    [file]:
      "const DOC='" +
      doc +
      "'; oracleProperty({law:{authority:\x60" +
      "$" +
      "{DOC} Section 2\x60}, model:n=>n>=5})",
  };
  assert.deepEqual(codes({ [doc]: "Limit six" }, before), ["stale"]);
});
test("delta replaces living requirement and fences do not invent scenarios", () => {
  const delta = "openspec/changes/adjust/specs/store/limit/spec.md";
  assert.deepEqual(
    codes(
      { [delta]: "## MODIFIED Requirements\n" + spec + " changed" },
      fixture,
      "adjust",
    ),
    ["stale"],
  );
  assert.equal(
    read({ [path]: spec + "\n~~~md\n#### Scenario: Fake\n~~~" }).scenarios.size,
    1,
  );
  assert.throws(
    () => read({ [path]: spec + "\n#### Scenario: At five" }),
    /duplicate/i,
  );
});
test("citations to a different pending change are inventory, not dangling links", () => {
  const files = {
    [file]: oracle,
    "openspec/changes/pending/specs/store/limit/spec.md":
      "## ADDED Requirements\n" + spec,
  };
  const state = read(files);
  assert.equal(state.pending.has(key), true);
  assert.equal(state.scenarios.size, 0);
  assert.deepEqual(compare(read({}), state), []);
});
test("changes inside comments cannot refresh a law", () => {
  assert.deepEqual(
    codes({
      [path]: spec + " changed",
      [file]: oracle.replace("model:", "/* new */ model:"),
    }),
    ["stale"],
  );
});
test("dropping the scenario and its last check together still requires review", () => {
  assert.deepEqual(codes({ [path]: "", [file]: "" }), ["removed"]);
});
test("a missing case in a modified requirement is visible", () => {
  const delta = "openspec/changes/adjust/specs/store/limit/spec.md";
  const before = {
    ...fixture,
    [path]: spec + "\n#### Scenario: Above\nThen allow",
  };
  assert.deepEqual(
    codes({ [delta]: "## MODIFIED Requirements\n" + spec }, before, "adjust"),
    ["removed"],
  );
});
