# Observatory techniques handbook

This handbook records the techniques used to make the standalone orbital observatory understandable, believable and responsive. A technique article should connect a specific engineering or artistic problem to the implementation, explain the alternatives and limitations, cite primary references, and show reproducible evidence. It is not a claim that every proposed technique is already implemented or that the fictional habitat is an engineering design.

## Foundation

- [Article template](article-template.md): the structure for new, source-aligned technique articles.
- [Evidence and review](evidence-and-review.md): citation, matched capture, provenance and review requirements.
- [Motion quality](motion-quality.md): class-specific curve intent, measurements, visual assessment and exception policy. This is a proposed engineering standard, not a report of passing new automated tests.
- [Rendering and performance](rendering-performance.md): physically motivated lighting/materials, bounded shadow profiles, distant detail and honest performance evidence.
- [Graphics quality presets and independent effects](graphics-quality-contract.md): proposed cross-device preference contract and per-effect benchmark/visual acceptance for twelve rendering techniques; no renderer changes.
- [Physical modeling and interactions](physical-modeling-interactions.md): shared metric room/aperture frames, collision-aware mechanisms, passenger grip and guide constraints, orbital assumptions, and Blender-to-GLB authoring.

## Planned articles

These are editorial areas, not yet-published articles or verified implementation claims.

| Area | Questions and starting points |
| --- | --- |
| Animation and cinematography | How do timing, pose, arcs, staging and camera transitions convey weight and physical continuity? Start with [travel cinematics](../../src/travel-cinematics.js), [tether view](../../src/tether-view.js), [crab animation](../../src/crab-animation.js) and [skylight camera](../../src/skylight-camera.js). |

An article is ready when its exact public source, evidence, citations, limitations and review are reproducible. Use the [gallery receipt](../gallery/receipt.json) as an example of existing single-view capture provenance; those gallery images are not matched before/after comparisons. If no matched baseline exists, state that explicitly rather than presenting a retrospective reconstruction as evidence.

All articles and illustrations must respect the [public demo boundaries](../public-demo.md), repository license and [original asset provenance](../asset-provenance.json). No private deployment, non-public records or personally identifying details belong in the handbook.
