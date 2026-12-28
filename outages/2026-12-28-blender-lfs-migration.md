# Initial editable Blender sources require Git LFS

## Symptom

The initial public source PR was green but contained eight editable Blender
sources as ordinary Git blobs. The intended source policy is Git LFS for
`.blend`, with deterministic `.glb` runtime assets in ordinary Git. The original
PR is held, not merged. This is a source-control setup issue, not a production
application outage.

## Root cause

The available repository connector supports ordinary Git objects and refs, not
authenticated LFS upload. Local Git LFS was installed, but the local GitHub CLI
reported no authenticated account. The desired LFS history cannot be obtained
merely by converting pointers after merging the ordinary-Git branch.

## Fix planned (open)

Use a separate reviewed public-main bootstrap. Its owner-only, trusted
repository-scoped transfer job accepts only two exact commands and a fixed
allowlist of the eight already-reviewed public Git blobs. No new raw Blender
Git objects are necessary. First prove the 43-byte synthetic LFS fixture
end-to-end; next verify the existing original objects, then create a clean
replacement rooted in the current public main with LFS pointer text and regular
Git GLBs. Once the replacement is qualified, supersede the unmerged original PR
and retire the one-time transfer workflow. No force/history rewrite, live
application changes, credential changes, or additional persistent permissions.

## Verification (pending)

The reviewed source blobs total 6,801,938 bytes. Local object hashes and the
loopback Git LFS transport tests can establish input identity and protocol
behavior, but they are not hosted LFS evidence. Do not claim recovery until the
synthetic hosted proof, exact cold downloads of all original source objects and
clean replacement CI/review are verified. See the [migration procedure](../docs/lfs-migration.md).

- [Initial public source PR, held unmerged](https://github.com/futuroptimist/observatory/pull/1)
