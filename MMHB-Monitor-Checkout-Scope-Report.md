# Monitor qualification checkout-scope recovery — 2026-10-03

Status: exact-runtime-scope adapter prepared and qualified in disposable fixtures. Target execution remains pending. No Replit AI used.

The uploaded Git inspection reports 304 unique untracked paths, with no tracked edits: 302 runtime paths and the reviewed qualifier/report. The original qualifier only allowed its own upload, causing CHECKOUT_SCOPE to stop before eight source pins and regression tests ran. The previously reported target HEAD, complete tree and branch matched.

The Shell adapter retains the original on-disk qualifier and report. It verifies the qualifier digest, then makes an in-memory reviewed copy with one checkout predicate replaced. Two additional reporting/preservation amendments record the policy in the private summary and include both artifact bytes in the final preservation check. All original commit/tree/branch, eight source pins, candidate hashes, synthetic tests, private output checks, and raw before/after Git snapshots remain enforced.

The exception requires every status record to be untracked, precisely the observed 302 runtime paths, and exactly the two pinned artifacts. Runtime file names are compared through a SHA256 digest of sorted NUL-separated byte paths. No wildcard accepts other runtime or application paths. Runtime contents are not read, moved, deleted, hashed or executed by the adapter. Individual runtime symlinks are treated as opaque; reviewed artifact symlinks fail their regular-file checks. No ignore configuration is changed.

## Verification actually performed

- 13 adapter fixtures passed using disposable real Git repositories.
- Successful fixtures passed the existing 32 actual monitor function cases.
- Original on-disk qualifier and report hashes remain unchanged here.
- Shell syntax passed.
- Failure fixtures covered tracked edits, extra application files, unknown or missing runtime paths, changed artifact digests, wrong source identity, auth/monitor source-pin mismatches, inherited credentials/Git/Node overrides, late runtime-path changes and late report-content drift.
- Adapter-level reads of the 302 runtime files were instrumented and remained zero. Sentinel runtime contents were absent from output. Git still performs its normal metadata inspections; this is not operating-system sandbox isolation.
- Accepted fixture summaries persist the exact checkout policy and verified source digest; checksum lists were rechecked.

Fixture root, commit/tree/branch and synthetic lockfile pin were substituted only in memory for tests. The delivered real-target values are unchanged. Fixtures establish behavior, not current production state.

## Digests

| Evidence | SHA-256 |
|---|---|
| Original qualifier | `738da9cc13154cde768530eebf9e2138e57722b25f531e7a6ad623ffc83f4027` |
| Original report | `20db44fb37ac66cdead0b783c5998441090fc3b3bb101ba0a630081b2ff76e12` |
| Exact 302 runtime path set | `12b103333ce8c092849989d4f8752d660873ce40ba2b1276c85512a01c5e35bb` |
| Resume Shell file | `733dfd35584ac79503ad8c931d00462a5557af26762765f9ed5021cfd8f13dca` |

Paste the supplied Shell block directly into the current workspace Shell. Do not upload the resume file into the checkout for this step; a new untracked file would correctly change the reviewed scope. The block requires the two already-uploaded artifacts and creates only the original qualifier's private evidence copies beneath .git/mmhb-review-evidence. It does not run account queries, application HTTP probes, installs, commits, pushes, merges or deployment.

Expected success is MONITOR_CANDIDATE_SYNTHETIC_CHECKS_PASS with 32 cases and primaryCheckoutPreserved=true. It remains a copied monitor candidate, not an applied application repair. Next work requires isolated frontend qualification against the current project and browser verification. Login cause and full-platform completion remain unverified. If the runtime path set changes, the adapter stops; it does not expand the exception automatically.
