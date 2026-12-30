# Retired one-time Git LFS migration of the original Blender sources

The one-time bootstrap is complete. Git LFS attributes apply to `*.blend` only;
`.glb` runtime files remain ordinary Git. The migration transferred eight
already-reviewed original public Blender blobs, totaling 6,801,938 bytes (largest
4,479,572 bytes), without writing Git refs or uploading new raw Git history.

## Current workflow: read-only verification

The earlier owner-only `issue_comment` transfer job and its `contents: write`
permission are removed by this retirement change. The executable migration
entry point fails closed before reading event data, credentials or accessing the
network. Its historical implementation is fail-closed to live endpoints and real
credentials; only the exact same-port literal HTTP loopback mock and synthetic
test token are permitted.
The workflow runs only on pushes to `main` and pull requests targeting `main`,
with `contents: read`, no persisted checkout credentials, no real remote LFS transfer and no
owner-comment activation. The ordinary source CI separately verifies the exact
LFS pointers, hydrated original bytes and ordinary Git GLBs.

The old proof and asset commands are historical, no longer valid operations.
Do not repost them or reopen the queue. Future editable Blender assets follow
normal Git LFS contributor workflow; do not restore the temporary writer or
change token permissions, credentials, billing limits or security settings.

## Recorded evidence

- [Synthetic 43-byte proof](https://github.com/futuroptimist/observatory/actions/runs/52448897690) and
  [eight original objects transfer](https://github.com/futuroptimist/observatory/actions/runs/52450048806)
  succeeded with cold download and zero remote ref writes.
- The clean replacement [PR #4](https://github.com/futuroptimist/observatory/pull/4)
  merged from public `main`. An independent fresh anonymous cold-cache download
  verified all eight exact LFS OIDs, byte lengths, original Git blob hashes and
  Blender headers, and all fourteen runtime GLBs remained ordinary Git.
- The [bounded timing repair #5](https://github.com/futuroptimist/observatory/pull/5)
  merged with [natural full main CI](https://github.com/futuroptimist/observatory/actions/runs/52479779783)
  and [read-only LFS verification](https://github.com/futuroptimist/observatory/actions/runs/52479779798)
  successful on exact main `f92ba3f9cefe711f50e6631279e7f9510a7142f2`.
- [Original PR #1](https://github.com/futuroptimist/observatory/pull/1) was closed
  unmerged as superseded; [migration queue #3](https://github.com/futuroptimist/observatory/issues/3)
  was closed completed. No branch or history deletion was performed.

The retirement change must qualify and merge before the previous workflow's
write capability is considered removed from the live default branch. See the
[paired incident record](../outages/2026-12-28-blender-lfs-migration.md).
