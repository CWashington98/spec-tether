# Spec Tether

Catch changes to an OpenSpec promise that leave its tests or TanStack Oracles laws untouched.

A team changes “grant entry at five” to “deny entry at five.” The implementation and the oracle still agree on granting entry. The tests pass. Spec Tether compares two Git commits and points reviewers to the unchanged oracle.

```text
stale access:entry-threshold/at-five example/limit.oracle.test.ts:4
```

**Experimental.** This is a static review signal. Run your tests and mutation checks separately. A changed callback can still be wrong, and an unchanged one may already cover the new wording.

## Try it

Use Node 22.13+ and Git. The checkout includes a [spec](openspec/specs/access/spec.md), a [real TanStack oracle](example/limit.oracle.test.ts) and a [Git integration test](test/cli.test.js) that reproduces the reversal in an isolated repository.

```sh
git clone https://github.com/CWashington98/spec-tether.git
cd spec-tether
npm ci --ignore-scripts
npm test
node src/cli.js scan
```

Run from this checkout against another Git repository. Both revisions must be available locally. Only committed files count, including when HEAD is the default. No code from the target is imported or executed.

```sh
node src/cli.js scan --repo /path/to/project --json
node src/cli.js check --repo /path/to/project --base origin/main --head HEAD
```

## Link one scenario

For a specification in `openspec/specs/access/spec.md`, use the capability path, requirement heading and scenario heading. Lowercase the headings, remove apostrophes and separate words with hyphens. Nested paths work. Keep the reference stable when changing the scenario body.

Use the existing TanStack Oracles law field. The URI is a convention implemented here. TanStack does not have to install this tool.

```ts
law: {
  authority: "openspec://access:entry-threshold/at-five",
  statement: "Grant entry starting at five.",
  limits: "Integer examples 4, 5 and 6.",
}
```

Or put the same identifier in an acceptance test title.

```ts
it("[access:entry-threshold/at-five] grants entry", () => {
  expect(allowed(5)).toBe(true)
})
```

A literal path such as `openspec/changes/access-policy/design.md` in an authority string creates a whole-document link. Any edit to the document may flag every linked law. Prefer scenario IDs when possible.

## Review a pull request

Run the CLI from a trusted, pinned checkout with both commits available in the target. With GitHub Actions, fetch full history and pass the merge base and proposed head. Begin with advisory reports. Keep the regular test runner in CI.

```sh
base=$(git merge-base origin/main HEAD)
node /path/to/spec-tether/src/cli.js check --repo . --base "$base" --head HEAD --json
```

- `scan` inventories existing links. JSON lists unlinked scenarios and unresolved references. It counts requirements without scenarios as one obligation each.
- `check` reports differences against the baseline. Existing unlinked scenarios can stay unchanged. Added or edited unlinked scenarios are flagged.
- `stale` means a promise changed while a matching oracle call or test callback stayed the same after TypeScript printing with comments removed. Review the cited decision and exercise a counterexample.
- `lost-link`, `dangling` and `removed` identify missing checks, missing targets and retired promises. Review intentional retirements with the owner.
- Exit 0 means inventory completed or no new findings. Exit 1 means review findings. Exit 2 means the comparison could not run.

A single changed OpenSpec delta is selected automatically. Use `--change NAME` to apply a specific change to the living specs. When several change folders are touched, run a separate comparison for each. ADDED and MODIFIED replace whole requirements. REMOVED drops them. RENAMED requires manual review and stops the check. Other pending scenarios can explain references but do not override living behavior.

## Limits

The CLI recognizes standard OpenSpec Markdown headings, direct `oracleProperty` calls with inline law objects, and direct `test` or `it` calls with inline callbacks in JS/TS test, spec and oracle files. It resolves simple local string constants and templates. Imported constants, wrappers, dynamic test factories, runtime skips and nonstandard Markdown need human review. A link says nothing about whether a test ran or its assertions are sufficient. A cosmetic change inside a link can hide drift. A change to a shared helper outside the link can produce a warning. The comparison reads selected Git blobs in memory with a 256 MiB per-command limit.

No hosted service, LLM or credentials required. MIT licensed.
