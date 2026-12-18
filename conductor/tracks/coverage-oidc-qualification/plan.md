# Coverage OIDC qualification plan

Base inspected: `bb8995e378186c1a02dec48434af4afbc9eb83ef`.
Owning issue: [#109](https://github.com/edithatogo/legislation/issues/109).

- [x] COV.01 Inspect instructions, exact source, producer and open proposals; reuse the existing issue and confirm no competing coverage PR.
- [x] COV.02 Prepare the report boundary and isolated OIDC publisher; observe focused tests fail before implementation, then qualify the boundary.
- [~] COV.03 Run frozen install, typecheck, tests, build, formatting, lint and applicable Conductor/security gates; retain exact outcomes, limits and independent review before any push or PR.
- [ ] COV.04 Verify hosted generation, Codecov processing and provider status at the exact PR head, then separately at receiving main.

## Observed starting point

The existing Coverage Report job runs real Vitest V8 coverage. Its uploader
references a token, lacks OIDC permission and allows upload failures. The
separate strict harness already runs coverage and its ratchet; those checks
and all existing thresholds remain unchanged.

Record a consumer PR only after one actually exists. Local implementation and
test results do not establish provider processing, hosted qualification,
receiving-main acceptance or a completed parent issue.

## Initial boundary qualification on 17 December 2026

Node 20.20.2 and pnpm 10.29.3 were verified from pinned distribution bytes.
The initial boundary suite failed on the missing implementation, then all 11
tests passed. Two workflow-identity regressions failed before their repair.
The expanded suite tests the actual inline uploader without a Git checkout.
Independent review found that a terminating newline was counted as an extra
source line; two regressions reproduced that error before the physical-line
counter was corrected. The resulting suite passes all 19 tests with no skips:

```bash
node --test tests/prepare-coverage.test.mjs
```

These standard-library `.test.mjs` checks exercise the CI artifact boundary
separately from the existing Vitest `*.test.ts` application suite. This keeps
the original producer command, measured application scope and thresholds
unchanged; infrastructure fixtures are not added to application coverage.

The physical-line regression log SHA-256 is
`bfd5b34b03cd94c054cbdaeee233f0cd13ec001b02c464690fd719ef095268af`;
the subsequent 19-pass log SHA-256 is
`7685e023b1e2f15987bcf24488ebb139704a1d0bfaa5fbe0e891e89802827c2c`.

### Coverage-only baseline on 18 December 2026

The restored frozen install completed with Node 20.20.2 and pnpm 10.29.3.
The lockfile remains byte-identical to the inspected base, with SHA-256
`4024e83de5eb72d498d151bef4f7e525c7015577c8e71b8b9d1858fc3e7cc496`.
The install retained pnpm's existing build-script approval policy; no new
approval or suppression was added.

Provider evidence from other consumers exposed a shared upload issue: using
the artifact directory as Codecov's source inventory discarded measured
source paths. The uploader now uses a separate new empty directory and an
explicit absolute report path. Its regression failed before the fix and the
expanded boundary suite passed all 20 tests. A further regression caught an
invalid `runner.temp` expression in job-level environment configuration.
Initializing that same path through an early `GITHUB_ENV` step produced the
expected two failing cases before repair; all 22 boundary tests now pass.
Source/counter validation, exact commit/run/attempt binding and the native
producer remain unchanged.

The required native commands were then run once each. Local Vitest worker
concurrency was limited through its supported `VITEST_MAX_WORKERS=2`
environment option; no tests, thresholds, package scripts or workflow commands
were removed or changed.

| Check                                                      | Observed result                                             |
| ---------------------------------------------------------- | ----------------------------------------------------------- |
| Frozen install, typecheck and build                        | Passed                                                      |
| ESLint, Biome error gate and Oxlint                        | Passed; existing lint warnings retained                     |
| Provider capability manifest gate                          | Passed, 16 tests                                            |
| `pnpm test:run`                                            | 154 passed, 10 skipped, 8 failed                            |
| `pnpm test:coverage`                                       | 154 passed, 10 skipped, 8 failed; no LCOV report emitted    |
| Provider-aware MCP/export gate                             | 8 passed, 9 skipped, 8 failed                               |
| Coverage ratchet and 11 other `tsx`-launched harness gates | Failed before their gate code could execute                 |
| `pnpm audit --audit-level high`                            | Failed: 3 critical, 28 high, 47 moderate and 7 low findings |
| Full formatting                                            | Same 16 unchanged baseline findings listed below            |

Every failed CLI test reported `listen EPERM` when the prescribed `tsx`
launcher attempted to create its local IPC socket, before application
execution. The same restriction blocked the coverage ratchet, no-placeholder
legal-data, Conductor, security/provenance, package-metadata, manifest-docs,
website-docs, install-snippets, channel-readiness, assistant-integration,
IDE-integration and release-note launchers. Their gate logic remains
unqualified. No alternate launcher, permission change or bypass was used.

The coverage-only baseline dependency audit failed separately from the IPC
restriction. That historical result is preserved above. The combined candidate
now includes the independently reviewed `dependency-audit-prerequisite`
increment, which updates the affected graph and explicitly repairs Zod 4
compatibility. Its unchanged manifest and lock passed the required audit with
no critical or high findings. No audit exception was applied. The inspected
open proposals do not own root `package.json` or `pnpm-lock.yaml`.

No real coverage report can be qualified from the failed producer run.
Hosted generation, provider processing, provider status and receiving-main
acceptance were pending at this local checkpoint. The coverage component
passed independent source review; the subsequent combined review and owner
draft-publication exception are recorded in the hosted continuation below.

### Earlier environment failures retained

Before the successful restored install, an environment restart removed the
temporary dependency installation. Two restoration attempts ended in SIGKILL;
the second limited installation to one CPU worker, 256 MB Node heap and one
network request. Earlier lint and build attempts exited 137. Those historical
failures are retained separately from the successful 18 December install,
lint and build; they are not the current blocker.

### Formatting exception

The 18 December full `pnpm exec prettier --check .` again reported these 16
baseline files, each verified byte-identical to the inspected base.
`AGENTS.md` and `conductor/workflow.md` explicitly permit scoped formatting
with this exception documented. The candidate does not reformat these
unrelated files:

- `.changeset/rust-cli-contract.md`
- `.changeset/rust-contract-validation.md`
- `.changeset/rust-contract-workspace.md`
- `.changeset/rust-http-integration-tests.md`
- `.changeset/rust-mcp-provenance-contract.md`
- `.changeset/rust-migration-parity.md`
- `.changeset/rust-parity-fixture.md`
- `.changeset/rust-provider-capability-contract.md`
- `.github/workflows/ci-learning-candidates.yml`
- `.github/workflows/ci.yml`
- `.github/workflows/rust-contract.yml`
- `CITATION.cff`
- `conductor/quality-maintenance-checklist.md`
- `conductor/requirements.md`
- `conductor/tracks/global_foi_legislation_gazette_coverage_20260721/metadata.json`
- `conductor/tracks/legislation-jurisdiction-mainstreaming/requirements.md`

Use the installed lockfile's Prettier 3.8.1 and Node 20.20.2 for the scoped
check of all seven changed files. The prior independent source review after
the physical-line correction does not qualify the new continuation or waive
the remaining repository gates.

## Rollback

Revert only this workflow/report-boundary and Conductor increment. Preserve
application source, frozen dependencies, tests, thresholds, other workflows and
release/mirror controls. Do not change account credentials or entitlement.

## Combined candidate before publication

The two separately reviewed increments were combined from unchanged main
`bb8995e378186c1a02dec48434af4afbc9eb83ef`. All eleven implementation,
dependency, test and changeset postimages match those component reviews.
The only overlapping path was `conductor/tracks.md`; both track sections were
retained after verifying their common formatted content was identical. These
Conductor records reconcile the historical and current evidence.

The existing verified frozen dependency installation was reused through an
untracked local `node_modules` link excluded from the index, tree and payload after checking identical manifest and lock
bytes. No new independent installation is claimed. On the combined tree,
all 22 coverage-boundary tests pass. The unmodified full native test command
reports 164 passed, 10 skipped and the same 8 `tsx` IPC failures. All eight
failure sections contain `listen EPERM`. No test was filtered, gate weakened,
launcher replaced or permission changed.

The required audit remains supported by the identical reviewed graph: zero
critical/high findings, 36 moderate and 3 low. The earlier component typecheck,
build, lint and provider-manifest successes bind byte-identical source and
dependencies. Full coverage and the twelve IPC-blocked gates remain incomplete;
no real report, hosted pass, provider processing or receiving-main acceptance
was established by that local run. Final combined review subsequently passed
at tree `05fad817446ea9a53ea714f88b7b57c37eac86ce`; the owner exception and
actual hosted evidence below preserve the failed local outcomes.

## Hosted continuation on 18 December

The owner explicitly authorized source publication as [draft PR #151](https://github.com/edithatogo/legislation/pull/151)
for the unchanged hosted checks. Reviewed tree
`05fad817446ea9a53ea714f88b7b57c37eac86ce` was published as
`e9388ff56e1b8b1446e67d9f3191d88b311e32ae`, based on unchanged main
`bb8995e378186c1a02dec48434af4afbc9eb83ef`. Independent combined review
passed; its receipt SHA-256 is
`aed7ea39d5ae8b085131c6fc3ef4340e6409e0145221730497b389e517fb7cf5`.
The exception permits hosted draft qualification and does not waive gates.
Ordinary merge remains conditional on all required checks and existing task
authorization; release, deployment, new spending and permission changes remain
outside this action.

[CI](https://github.com/edithatogo/legislation/actions/runs/50249667504) passed
all three Node 18/20/22 test jobs: each ran 172 passing tests and 10 configured
skips, with no failures. Native checkout was merge revision
`fcddfdb16e3deb1ad169d7f7c5d7afd8f08647d0`. The
[strict harness](https://github.com/edithatogo/legislation/actions/runs/50249667423)
also passed the real coverage command, existing ratchet, high-severity audit
and all prescribed provider, security and release gates. All 16 exposed
required contexts passed. The unrelated load-test condition remained skipped
and is not counted as a pass.

The [Coverage Report and OIDC upload](https://github.com/edithatogo/legislation/actions/runs/50249667417)
passed. The producer checked out the exact PR head, passed all 22 boundary
tests and 172 native tests, and emitted 19 measured source files with 983 DA
lines and 587 covered lines. Report SHA-256:
`224ce87baa490a329c50c5011a1c44c241864b66e8ee05a4034e872485eb9fee`.
Artifact `17206126354` independently matches the logged ZIP digest and contains
only `coverage.lcov` and its same-run receipt. Codecov reports the exact head
complete, the sole `unittests` upload MERGED, and `codecov/patch` successful.
Its processed totals are 19 files, 1081 lines, 541 hits and 110 partials
(50.04%). The 1081 lines match the union of DA and branch line numbers; these
provider counters are not substituted for the producer's DA counts.

[Dependency Review](https://github.com/edithatogo/legislation/actions/runs/50249667600)
was the sole failed check: its unchanged moderate threshold rejected three
advisories on fast-uri 3.1.7. The linked dependency track prepares the minimum
compatible 3.1.9 correction. Its subsequent exact source review and published
qualification are recorded below. Receiving-main acceptance remains pending.

## Second hosted checkpoint and supported brace-expansion repair

The independently reviewed fast-uri tree
`67492afca627b4b86033b0934d155229e1a7b797` was published as
`9afaba512ac0d5ade85fc8ea4fe07014e330940d`.
[Native CI](https://github.com/edithatogo/legislation/actions/runs/50251660895),
[the strict harness](https://github.com/edithatogo/legislation/actions/runs/50251660898),
and [coverage generation/upload](https://github.com/edithatogo/legislation/actions/runs/50251660811)
all passed again. Native checks used merge revision
`57546b4d29e0888b4c4265f467cd227178d74878`; coverage measured the exact PR head.

The actual second report is 19 files, 983 DA lines and 588 covered lines,
SHA-256 `d4e533bb64bffc625cc3d349e0dbaf40251e8bc7a4e5f38356ee08069013b10e`.
Artifact `17206732725` was independently downloaded and its checksum, receipt
and counters verified. Codecov completed its sole MERGED upload and successful
patch check: 19 files, 1081 branch-inclusive lines, 543 hits and 109 partials
(50.23%). The DA and branch line union is independently verified as 1081.
Earlier counters remain attached only to their original head.

[Dependency Review](https://github.com/edithatogo/legislation/actions/runs/50251660818)
accepted fast-uri 3.1.9 but failed on moderate advisory
[GHSA-q2hr-2g5m-vwhr](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr)
for brace-expansion 5.0.11. The dependency track records the complete audit
comparison against base lock additions and the supported modern/legacy fixes.
It adds one ordinary dependency compatibility test; production source,
coverage configuration, native commands and thresholds are unchanged. Exact
repair review, hosted qualification and receiving-main acceptance remain
pending; no earlier PR pass qualifies those later revisions.

No formal GitHub approval was observed at the current published head.
`CONTRIBUTING.md` requires at least one approval. The draft-publication
exception does not waive that review requirement; ordinary merge and
receiving-main qualification are not assumed.
