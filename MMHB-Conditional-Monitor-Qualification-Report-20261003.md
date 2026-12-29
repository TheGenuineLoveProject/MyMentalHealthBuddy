# Conditional continuation of the monitor qualification

The latest uploaded result reports HEAD `459f3956ecf5435a9f37d51c4f32c989ebcd9e7e`, complete tree `f15edf60900ffe2cb91f55809c762ab64f604af7`, branch `mmhb/deploy-ed35be885b6d`, and 307 untracked paths: 302 runtime paths and three additional paths beyond the required qualifier/report. The previous filename-only inspector required exactly two additional paths and 306 total paths. Three additional paths are sufficient to reject that guard. Requiring an exact count of unknown names was unnecessarily strict for a read-only filename query.

The latest result does not expose the three names or the runtime path-set digest. Its shared `STATUS_INVENTORY_CHANGED` failure label does not establish whether the digest also differed. This report does not assume the three paths are our diagnostic artifacts or treat their contents as reviewed.

## Observed evidence and current limits

| Evidence | Result |
|---|---|
| Latest uploaded source identity | Matches the expected HEAD/tree/branch above |
| Latest reported runtime count | 302; latest runtime digest not reported |
| Latest additional path count | 3; names unknown |
| Earlier runtime inventory inspection | Exact 302-path digest matched |
| Required qualifier/report fingerprints | Previously matched; new command checks them again if no unknown names remain |
| Direct access to `/home/runner/workspace` from this session | Unavailable |
| New target execution | Pending |
| Application repair/build/browser verification/deployment | Not performed |
| Normal sign-in and production database identity | Still unverified |

The earlier workspace account check reported an account with a configured password. It did not test the password, establish production database identity, or identify the login failure. This continuation performs no account check.

## One conditional Shell command

`MMHB-Continue-Monitor-Qualification-20261003.sh` is designed to be pasted inline into the existing project Shell. No new upload is required; uploading another wrapper would itself add an unreviewed path.

1. Require the exact workspace, a nonsymlink Git directory, the expected full source identity, unique untracked-only status rows, both required artifact paths, and the exact 302-path runtime inventory digest.
2. Allow a bounded filename inventory of zero through 32 additional paths. This permits reporting names, not arbitrary acceptance of their contents. More than 32 stops without an incomplete name list.
3. Classify every path before opening artifact contents. An unrecognized path produces `UNREVIEWED_PATH_NAMES_CAPTURED`, JSON-escaped names, `qualificationAllowed=false`, and `qualificationRun=false`. Unknown contents remain unopened. No candidate evidence is created on that branch.
4. If all additional paths exactly match the fixed names below, validate their SHA-256 hashes. No glob or basename-only exception is used. ZIP files are hashed without extraction; uploaded Shell files are not executed.
5. Run the pinned original Python qualifier through an in-memory adapter. Its eight source pins, candidate pins, actual 32-case monitor regression, and checkpoint verification remain enforced. The adapter changes only the checkout exception, accepted artifact preservation map, result metadata, and an additional raw-status preservation check. Original source/artifacts remain in place.
6. Compare full source identity, raw NUL-delimited status, and every accepted artifact's bytes across the handoff and qualification. All accepted-artifact reads use a bounded, nonsymlink file descriptor. No application patch is applied.

## Fixed permitted artifact identities

The following are exact root-relative filenames and hashes freshly checked against our saved copies. Their presence in the target is not assumed.

| Required file | SHA-256 |
|---|---|
| `MMHB-Qualify-Monitor-Classification.py` | `738da9cc13154cde768530eebf9e2138e57722b25f531e7a6ad623ffc83f4027` |
| `MMHB-Monitor-Classification-Report.md` | `20db44fb37ac66cdead0b783c5998441090fc3b3bb101ba0a630081b2ff76e12` |

| Optional exact artifact copy | SHA-256 |
|---|---|
| `MMHB-Resume-Monitor-Qualification.sh` | `733dfd35584ac79503ad8c931d00462a5557af26762765f9ed5021cfd8f13dca` |
| `MMHB-Monitor-Checkout-Scope-Report.md` | `828562f652d69c1a2cbae7b5273b5ad4a8e9c75ce5a62f8916e002bd5e7afec1` |
| `MMHB-Monitor-Checkout-Scope-Evidence.zip` | `4673aae3157b4cbfa8e543a21c5d4b0e2cc0e80435577650b1f084b0ff5d0931` |
| `MMHB-Inspect-Monitor-Scope-Rejection.sh` | `a23c7b303564214970952b71ba8b322472e0260dd9f84d4e450a538407569b28` |
| `MMHB-Monitor-Scope-Rejection-20261003.md` | `2f2e9678edb992eb09649e88fbb83166ce34f5dda3d456f8111555eab781d2d8` |
| `MMHB-Monitor-Scope-Rejection-Evidence.zip` | `b5c24f6918402192e1af5df1b6ebd96951c3ac91530b41d524d5a850765dcb61` |
| `MMHB-Identify-Two-Unexpected-Paths.sh` | `26d524d10274c04bd3e7d396c7f2554a4ad4c41508c89e40904f55a017b83672` |
| `MMHB-Two-Unexpected-Paths-Checkpoint-20261003.md` | `cba7d36716f94be482ab31219ab0fa65de7e46bfd4d262988cbef6381e17d088` |
| `MMHB-Two-Unexpected-Paths-Evidence.zip` | `c190f97baef14bb607acd9e5d263264c0518494425829b7817a74fbc052d7974` |
| `MMHB-Monitor-Classification-Evidence.zip` | `1c75779ef60707b4e4fec6bcd5ea3d8abe91f47c39ce2351cecb5c7301510b9d` |

Runtime scope digest: `12b103333ce8c092849989d4f8752d660873ce40ba2b1276c85512a01c5e35bb`, computed from sorted exact path bytes joined with NUL and no trailing NUL. Runtime contents are opaque: not read, hashed, moved, deleted, or written by this command. Their unchanged contents cannot be established from Git status alone.

Artifact reads reject symlinks, nonregular files, and files over 1 MiB. `O_NOFOLLOW` prevents a substituted leaf symlink; `O_NONBLOCK` plus descriptor type checks prevents a substituted FIFO from blocking. Reads are bounded and descriptor size/mtime/ctime are compared before and after reading. The original qualifier's accepted-artifact reads use this same protected helper.

Python runs with `-I -B`. Git replacement objects, alternate Git environment variables, optional locks, filesystem monitoring, and hooks are disabled. Each Git call has a 30-second timeout. Child Git/Node environments exclude database credentials and Node preloads. These are program-level controls, not OS isolation.

## Tests actually run

**26 guard cases passed in disposable real Git repositories. Four accepted fixtures each ran and passed the same actual 32 monitor regression cases.** Synthetic root/HEAD/tree/branch/lock substitutions exist only in the test harness; delivered target constants are unchanged. No target account or live service was accessed.

The saved test results enumerate all cases, including:

- Zero, one, three, and ten verified artifact copies accepted.
- Unknown paths, including whitespace/newlines and a nested known basename, reported without opening their contents.
- Wrong artifact hashes, oversized files, symlinks, and symlink substitution between checks/open rejected.
- Exactly 32 unknown names enumerated; 33 rejected without a truncated completeness claim.
- Missing required artifacts, wrong source tree, tracked edits, and changed runtime inventory with the same count rejected.
- Both authentication and monitor source pins remain enforced.
- Raw-status changes during enumeration/handoff/tests and accepted-artifact byte changes detected.
- Database credentials, Git overrides, and Node preload variables excluded.

Bash syntax passed. The inline Python payload was compared byte-for-byte with the tested module. Accepted fixtures verified every checkpoint hash and persisted summary. Independent reviewers checked the scope, privacy, and preservation design.

## Checkpoint and next result

COMMAND_ID=MMHB-CONDITIONAL-MONITOR-QUALIFICATION

LOCAL_QUALIFICATION=PASS:26_GUARD_CASES;32_MONITOR_CASES_PER_ACCEPTED_FIXTURE;BASH_SYNTAX

TARGET_EXECUTION=PENDING

APPLICATION_APPLIED=false

ACCOUNT_QUERIES=0

DEPLOYMENT=NOT_RUN

RELEASE_QUALIFIED=false

If unknown paths remain, share only the sanitized `RESULT=` line and review their identities before any broader exception. If the command reports `MONITOR_CANDIDATE_SYNTHETIC_CHECKS_PASS`, candidate evidence copies were qualified; isolated frontend lint/build and browser checks remain next. Neither result means normal sign-in or the platform is complete.

No application rollback is necessary because the command does not apply a repair. Existing source/artifacts are preserved; failed guards do not remove them. Successful qualification creates private evidence under Git metadata only.

The next Shell check normally takes under a minute if Git and Node respond promptly. Remaining repair/release timing cannot be estimated responsibly before current blockers and production evidence are resolved.

## Deliverable hashes

- Shell: `ac822f8216aa14adbce660b37a472330acd4ab00b325999de4ae0588e440b34b`
- Tested adapter: `c29e24c3c3a3e404eaffd883905c88cf24faae92acf40dd72dffa32e6b65aec4`
- Test harness and results hashes are recorded in the evidence bundle's `SHA256SUMS`.
