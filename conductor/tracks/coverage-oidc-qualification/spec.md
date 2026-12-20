# Coverage OIDC qualification

Owning [issue #109](https://github.com/edithatogo/legislation/issues/109).
Central coordination: [repository-standards #3](https://github.com/edithatogo/repository-standards/issues/3)
and [PR #558](https://github.com/edithatogo/repository-standards/pull/558).

## Scope

Keep the existing frozen dependency install, Node 20 runtime family, pnpm
10.29.3, Vitest V8 producer command and coverage thresholds. Preserve application
source behavior, required checks, compatibility names, provider support claims
and release controls. The combined candidate also includes the separately
reviewed `dependency-audit-prerequisite` increment: its specification bounds
the necessary dependency and Zod compatibility changes. Coverage code does
not add further dependency changes.

Replace the token-dependent upload with an isolated OIDC job. The producer
checks out the exact PR head or push commit, executes `pnpm test:coverage`, then
checks each report path and source byte against that commit. Line and branch
counts must be consistent; the complete report must contain measured and
executed source lines. Preserve the producer's file scope, including any empty
individual records. Test and function names are discarded; only relative source
paths and numeric coverage enter the LCOV.

The artifact contains exactly that LCOV and a commit/checksum/count receipt,
including the workflow run and attempt. Pass the producing step's artifact ID
to a separate job; fail on a download digest mismatch. The uploader has no
checkout, validates the artifact again, executes no repository helper, and
checks the current run/attempt and measured SHA with explicit branch, PR and
repository metadata. Initialize runner-derived artifact paths in an early step
through `GITHUB_ENV`; job-level expressions must not require a runner context.
Its working directory and network root are a separate,
new empty directory; the explicitly selected report stays in the validated
artifact directory. This avoids presenting artifact filenames as a source
allowlist to Codecov. Disable report discovery, plugins, file fixes and
telemetry. Fail on upload errors. Fork PRs retain generation and checks but do
not enter the OIDC job.

## Qualification

Node 20.20.2 is the exact runtime candidate within the existing Node 20 family.
pnpm remains 10.29.3. Check the Node archive against the official
actions/node-versions release digest and pnpm against npm registry integrity.
Retain the reviewed prerequisite lock rather than resolving another dependency
graph for the coverage increment.

Use focused standard-library Node tests outside Vitest's measured test
selection. Observe a failing checkpoint before implementation, then run the
boundary tests and applicable repository gates. Local artifact validation must
not upload to Codecov or imply a hosted run identity.

A passing uploader does not prove provider processing. Require the actual
test-generating log, complete nonempty Codecov report and provider-issued
check/status for the exact PR commit. Reconcile receiving main separately after
merge. Keep provider acceptance pending until these receipts exist.

## Boundaries

Dependency and validation changes are limited to the documented audit
prerequisite. No production source is added for coverage, and thresholds,
credentials, services, package releases, deployments, mirror submissions and
automatic merge remain outside this increment. Follow AGENTS and Conductor publication
gates; keep the change local until required checks and independent review pass.
