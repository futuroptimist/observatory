# Evidence and review

## Citations and original illustrations

Use a direct link to primary research, an author's manuscript or an authoritative versioned tool manual. Record the author or responsible organization, title, publication year/version and DOI or stable source URL. Check the reference and the precise claim it supports; a reference for an animation principle is not evidence that a project meets a quantitative threshold. Paraphrase rather than reproduce protected diagrams or substantial text.

Use only original repository renders and graphics with documented ownership or compatible permission. Inspect the [asset provenance](../asset-provenance.json), [repository license](../../LICENSE) and [public demo boundaries](../public-demo.md). A captured window, overlay, text or asset can leak much more than the subject of the illustration. Keep the public standalone build offline and synthetic; inspect source, image pixels, captions and metadata for private identifiers, data, communications, credentials and unintended third-party content before adding a record. Do not import private history or assets to backfill a public comparison.

## Reproducible captures

A before/after comparison is meaningful when both renders share a controlled experiment, not merely a similar-looking camera. Start from independently checked out immutable public baseline and candidate source revisions. Verify original assets, lockfile and build receipt. Follow the repository's qualification requirements and normal asset acquisition on each revision. In its normal project checkout, the existing browser smoke supports capture via:

```sh
npm ci
npm run qualify:site
npx --no-install playwright install chromium
npm run test:browser -- --capture .build/techniques/example/baseline
```

Run the corresponding candidate capture from its own checkout to its own output directory. Use the actual target scene or interaction; the example invokes the existing general smoke, not an article-specific replay. The [capture implementation](../../scripts/public-browser-smoke.mjs) uses the running local browser build and ordinary gameplay inputs. Record actual commands, including any article-specific replay path and real results. Do not inject hidden state merely to manufacture a visual comparison; isolated deterministic geometry/animation fixtures can be valuable diagnostics if explicitly labeled and kept separate from actual gameplay evidence.

Record, for each side:

- Immutable public commit and source tree, package/lockfile and resulting Worker build digest, actual tool and pinned browser versions, OS/hardware or renderer class and any fallback.
- Scene, route and direction, actor and camera pose (position, quaternion, field of view), input sequence, relevant phase/playhead, orbital/simulation time and seed or deterministic initial conditions when available.
- Viewport, device-pixel ratio, quality and actual effective graphics/shadows, browser input type, motion preference, exposure/lighting and any other variable relevant to the technique.
- Original image or clip filename, capture method, dimensions or duration/frame rate, SHA-256, relative artifact location and any derived image encoding/crop procedure. Preserve original framing and disclosure of edits; derivative images have their own digest.
- Matching tolerances set before comparing: camera, phase, animation time, geometry, viewport and rendering conditions as appropriate, plus the actual differences. If a variable is intentionally changed, isolate and name it.
- Test commands/results, observed errors, reviewer and limitations. Do not label a slower or weaker rendering mode a pass for a different target mode.

The current [gallery receipt](../gallery/receipt.json) demonstrates real single-view frame and build provenance. The existing smoke does not by itself guarantee matched simulation times/seeds between independent runs or supply every field above; augment a future article's evidence rather than silently assuming equality. If no authentic comparable baseline can be reproduced, say so and use a clearly labeled current-only observation or original explanatory diagram instead. Never invent a missing screenshot, hide an unmatched condition or infer motion quality from a single still.

Use meaningful alt text describing the visual distinction, and a caption explaining the measured change, units, source/phase and any non-matched condition. Use a short actual sequence or timestamped frame strip for motion; stills alone cannot establish acceleration, cadence or perceived continuity.

## Review

Check exact source and immutable evidence identities. Confirm public-boundary and asset/license review, valid relative links and citations, reproducibility, and ordinary required qualification and hosted review. An article should describe actual outcomes rather than predictable or anticipated results. Follow the [motion quality rubric](motion-quality.md) for animation-specific acceptance.

Separate a desktop browser pass, responsive portrait evidence and an actual physical device or controller session; describe the hardware only if actually tested. No public release or sharing change follows automatically from preparing a documentation article.
