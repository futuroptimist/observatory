# Initial editable Blender sources require Git LFS

## Symptom

The initial public source PR was green but contained eight editable Blender
sources as ordinary Git blobs. The intended source policy is Git LFS for
`.blend`, with deterministic `.glb` runtime assets in ordinary Git. This was a
source-control setup issue, not a production application outage.

## Root cause

The available repository connector supports ordinary Git objects and refs, not
authenticated LFS upload. Local Git LFS was installed, but the local GitHub CLI
reported no authenticated account. The desired LFS history cannot be obtained
merely by converting pointers after merging the ordinary-Git branch.

## Resolution and verification

A narrowly scoped, owner-only public-main bootstrap transferred the exact
43-byte synthetic fixture, then the eight existing reviewed public Git blobs
(6,801,938 bytes), with no remote ref writes. The exact hosted runs are
[synthetic proof](https://github.com/futuroptimist/observatory/actions/runs/52448897690)
and [original objects](https://github.com/futuroptimist/observatory/actions/runs/52450048806).
A fresh independent anonymous Git LFS cache download of the merged clean
replacement verified all eight pointer OIDs, byte lengths, original Git blob
SHA-1 hashes and Blender file headers. All fourteen runtime GLBs remained
ordinary Git. [Replacement PR #4](https://github.com/futuroptimist/observatory/pull/4)
merged without rewriting history.

A separate inherited transit timing defect caused the original replacement's
natural main browser gate to fail. [Repair PR #5](https://github.com/futuroptimist/observatory/pull/5)
corrected it and merged; exact main `f92ba3f9cefe711f50e6631279e7f9510a7142f2`
then passed [full CI](https://github.com/futuroptimist/observatory/actions/runs/52479779783)
and [read-only LFS verification](https://github.com/futuroptimist/observatory/actions/runs/52479779798),
with the original asset tree unchanged. This is the verified recovery of the
source-control migration, not evidence of an application deployment.

After recovery the owner authorized closure of superseded [PR #1](https://github.com/futuroptimist/observatory/pull/1)
(unmerged) and the completed [queue #3](https://github.com/futuroptimist/observatory/issues/3).
Both are closed. The retirement change removes the one-time writable workflow
path and disables its entry point, retaining read-only verification and all
original source/runtime assets. Live default-branch retirement requires the
retirement change itself to qualify and merge; it does not alter credentials,
repository security settings, history or deployment. See the
[retired migration procedure](../docs/lfs-migration.md).
