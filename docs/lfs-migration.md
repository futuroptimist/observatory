# One-time Git LFS migration of the original Blender sources

This bootstrap is intentionally separate from the initial application source PR. It
adds Git LFS attributes for `*.blend` only; `.glb` runtime files remain ordinary
Git. It never commits source bytes or updates Git refs. The previous public PR
contains eight already-reviewed original Blender blobs; this transfer uses those
exact existing Git blob coordinates, not a new raw blob upload. They total
6,801,938 bytes, with the largest file 4,479,572 bytes.

## Trust and authorization

The write-capable job is scoped to `contents: write` in this repository, and runs
only on a newly created issue comment from the exact repository owner's numeric
account on an open owner-created issue titled `Observatory LFS migration queue`.
Both the job condition and the runner script independently check the repository,
owner, sender, queue and event context. The job checks out the trusted default
branch event SHA, not PR code. The separate PR/push verification job has only
`contents: read` and is for local mock tests. No PAT, deploy key, credential
setting or persistent secret is required. The GitHub Actions token is ephemeral;
the isolated Git credential helper is limited to this repository's HTTPS LFS
endpoint. Raw event data, file bytes, credentials and transfer URLs never appear
in the receipt. There are no ref writes, external arbitrary URLs, shell inputs,
or user-supplied object coordinates.

The only valid commands (exact comment body) are:

```text
@observatory-lfs-migrate-v1 proof
@observatory-lfs-migrate-v1 assets
```

The first transfers a 43-byte committed synthetic fixture (not personal data),
then verifies a cold download. Before any asset transfer, that exact proof must
be successfully downloaded from a separate empty LFS cache. The second command
can only address the eight fixed reviewed original blob identities in the
script. Every Git SHA-1, full-file SHA-256, length and Blender magic must match
before the first LFS upload. Only `git lfs push --object-id` is used. Each exact
object is downloaded into an independent empty LFS cache and verified. The
GitHub LFS batch protocol handles existing objects without uploading them again.
No Blender execution or arbitrary source path is allowed.

Expected result: `OBSERVATORY_LFS_COLD_TRANSFER_PASS`, matching paths, SHA-256
OIDs and lengths, and `remoteRefWrites: 0`. A local loopback mock pass is not
hosted LFS evidence. Stop on any incomplete or ambiguous hosted result; do not
publish pointers until the exact hosted transfer and independently cold-verified
object download succeed. Do not send repeat commands while a transfer is active.
A clean replacement PR can then be rooted in current public main, with ordinary
Git LFS pointer text for the eight `.blend` sources and regular Git GLBs.

This job is a one-time migration mechanism, not a general-purpose art uploader.
Close the queue issue and retire the write-capable workflow after the clean
replacement is qualified, without removing any original asset from LFS. Do not
change repository token permissions, billing limits, credentials or security
settings to bypass a failure. The known initial raw-source PR is not to be merged.

References: [GitHub issue-comment event](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#issue_comment),
[workflow token](https://docs.github.com/en/actions/tutorials/authenticate-with-github_token),
[Git blob API](https://docs.github.com/en/rest/git/blobs),
[Git LFS batch protocol](https://github.com/git-lfs/git-lfs/blob/main/docs/api/batch.md).
