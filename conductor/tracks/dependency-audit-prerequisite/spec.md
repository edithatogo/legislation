# Dependency audit prerequisite

## Purpose

The required root dependency audit failed during the coverage qualification for
[issue #109](https://github.com/edithatogo/legislation/issues/109) and
[repository-standards #3](https://github.com/edithatogo/repository-standards/issues/3).
Repair the affected root dependency graph in a separate reviewable increment.
The inspected three open proposals do not own root `package.json` or
`pnpm-lock.yaml`; this work does not replace the docs-site or Rust updates.

## Scope

Use published fixed versions for the 12 packages identified by the actual
high/critical audit. Keep supported major versions where a fix exists. Update
exact security overrides that pin vulnerable versions, preserving unrelated
dependency declarations and tooling commands. The direct Zod dependency needs
version 4 for the reported fix; explicitly preserve ordinary input validation,
configuration defaults and error handling through focused compatibility tests.

The actual PR #151 Dependency Review subsequently rejected fast-uri 3.1.7
under its unchanged moderate threshold. Its bounded follow-up updates only
that package to the minimum common fixed version, 3.1.9, within both existing
AJV parent ranges. Preserve other locked packages and the stricter gate.

The next actual Dependency Review failure concerns brace-expansion 5.0.11.
Compare the complete current advisory list with base lock additions; limit
this continuation to newly introduced affected versions. Use fixed 5.0.12
for the existing minimatch 10 parents and fixed 1.1.21 within the legacy
minimatch 3 range. Add an ordinary brace-pattern compatibility regression
before the change, retaining its actual callable-export failure and later
pass. Include only the legacy backport's necessary transitive dependencies.

Retain Node 20.20.2 and pnpm 10.29.3 for qualification, all native tests and
coverage thresholds, provider claims, stable CLI aliases and publication
controls. Do not reproduce exploits, fabricate legal records, suppress audit
findings, skip failed gates or change the prescribed `tsx` launcher.

## Evidence and acceptance

Observe the new Zod compatibility checks fail on the upgraded dependency before
repairing the affected application calls. Regenerate the lock through pnpm,
verify a frozen install, then run the required audit and native checks. Record
local IPC restrictions separately from dependency or application failures.
Require independent source review. Hosted and receiving-main acceptance remain
pending until observed. The recorded owner exception authorizes draft source
publication for hosted qualification despite local IPC failures; it does not
waive any required gate or authorize package publication, deployment or
registry submission.

Primary references include the [Vite advisory](https://github.com/advisories/GHSA-p4f5-76q4-ffq7),
[SDK advisory](https://github.com/advisories/GHSA-22jm-h49p-29qw),
[Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) and
[official Zod migration guide](https://zod.dev/v4/changelog).
