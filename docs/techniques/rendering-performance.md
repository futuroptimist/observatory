# Rendering and performance

## Problem and context

A small, richly furnished room sits inside a much larger moving orbital station. The lighting should convey which celestial body is visible and where the surfaces are, without confusing a browser player's navigation. Rendering every distant detail, every shadow-casting light and every device pixel at the highest quality would spend resources on detail the viewer may not perceive. The public Observatory instead preserves physical silhouettes and responsive input, then spends a bounded rendering budget on what matters at the current view.

The implementation discussed here is the public source at [commit `9e97c1c150839def176b3dbbf975416d392c96e7`](https://github.com/futuroptimist/observatory/commit/9e97c1c150839def176b3dbbf975416d392c96e7). The package pins Three.js **0.180.0** (r180) and stats.js **0.17.0** ([package](../../package.json), [lockfile](../../package-lock.json)). This article documents existing techniques, not a new renderer or a measured performance improvement.

## Technique and alternatives

### Plausible materials and physically motivated light

Three.js's [r180 standard material][three-material] uses a metalness/roughness physically based model. Rather than using glossy metal for every object that looks manufactured, distinguish the optical surface from its structural substrate. Painted steel and an enamel-coated shell are predominantly dielectric at the visible outer layer; exposed brushed metal has stronger metallic response. A curated palette in [`surfaces.js`](../../src/surfaces.js) enhances chosen surfaces while retaining the author's original color and authored maps. The tested alternative of replacing maps indiscriminately would lose material context and art direction.

Brent Burley's [2012 SIGGRAPH course notes][burley] discuss measured material behavior, practical reflectance models and art-directable parameters in film production. That is a useful precedent for a physically plausible vocabulary, **not** a claim this browser scene reproduces Disney's renderer or uses an identical BRDF. Actual appearance still depends on illumination, authored textures, the renderer, tone mapping and display.

[`orbital-lighting.js`](../../src/orbital-lighting.js) derives the Sun and Saturn directions from the same orbital state as the visible sky. Direct sunlight scales approximately as the inverse square of Sun distance, bounded for art direction; reflected Saturn illumination uses a Lambert phase function and bounded inverse-square disk weighting. A deterministic 19-direction sample of the solar disk accounts for globe occultation and approximates ring attenuation. The two directional sources therefore can cast different shadows even while the room rotates. The intensity constants are artist-tuned weights, **not** watts, lux or measured Saturn radiance. Static environment lighting, hemisphere/ambient fill and a practical light retain legibility through eclipses, instead of expensive real-time global illumination. The soft planetary shadow filter approximates a broad source rather than solving a physically exact extended-light transport problem.

[`app.js`](../../src/app.js) configures an antialiased WebGL renderer, sRGB output, ACES filmic tone mapping and exposure 1.1, with bounded environment intensity 0.38. The pipeline is a deliberate realtime approximation; it is not HDR calibration or a substitute for captured radiometric measurements.

### Two dynamic shadow maps, a bounded quality budget

The [Three.js shadow guide][three-shadows] explains the cost of rendering casters from each shadow-casting light's view before rendering the viewer's scene. The Observatory uses two independent **directional** maps for the visible celestial lights, not a shadow-casting light at every practical lamp. Opaque standard-material meshes participate; transparent glazing, holographic or basic-material guides do not falsely block light. Distant furnishings receive shadows but do not cast them. The source keeps the celestial cameras oriented continuously as the direction changes, refreshes both enabled maps for each station render, disposes formerly allocated targets on profile change, and avoids stale shadows on moving geometry.

Shadow mapping stores finite depth samples. Shadow acne is false self-shadowing caused by depth mismatch; increasing bias or normal bias can avoid it, but may move a contact shadow away from the object or distort shallow-angle edges. The [r180 shadow source][three-shadow-source] documents the parameters. Current project settings use depth bias -0.00032 and normal bias 0.018, and bounded orthographic extents (14 to 24 scene units per side). These are specific tuned source values, not a general prescription for a different scene. Inspect feet, furniture corners and opposing light directions before changing them.

[`graphics-preferences.js`](../../src/graphics-preferences.js) centralizes device-qualified profiles:

| Tier | Desktop map size, each | Coarse-pointer size, each |
| --- | ---: | ---: |
| Off | 0 | 0 |
| Low | 256 × 256 | 128 × 128 |
| Medium (default) | 512 × 512 | 256 × 256 |
| High | 1024 × 1024 | 512 × 512 |
| Ultra | 2048 × 2048 | 512 × 512 |

The hardware cap rounds down to a supported power of two. The display reports effective size and device limitation rather than the requested tier alone. Two medium desktop maps represent 524,288 texels; two ultra desktop maps 8,388,608 texels, **16 times** the sample allocation. This is a source-derived arithmetic comparison, not a measured 16× GPU slowdown or exact VRAM estimate (allocation format, passes and implementation overhead matter). Off disables both casters. Unlike skipping arbitrary shadow frames, reducing map resolution retains temporal updates.

### Preserve recognizability before distant detail

Hugues Hoppe's [1997 view-dependent refinement work][hoppe] motivates adapting geometric detail to screen-space appearance rather than a fixed object distance alone. The Observatory does **not** implement his progressive mesh algorithm or geomorphs. Its simpler scene-specific method in [`distant-furnishings.js`](../../src/distant-furnishings.js) keeps authored permanent core furniture visible and toggles a separate layer of fine detail. Six modules use public authored distant GLBs; the remaining modules use their actual procedural room furnishings. All follow the physical shell transforms and shared deck geometry. Frustum culling and disabling distant shadow casting reduce unnecessary work without making the station an empty silhouette.

For a perspective view, the source estimates the projected diameter of a representative 0.60-unit feature as approximately

`px = 0.60 × viewportHeight × zoom / (2 × tan(fov / 2) × distance)`.

Here distance is clamped to at least 0.08 and accounts for the furniture bounding sphere; the orthographic path uses camera height instead. This is a feature-size proxy, not a bounded screen-space geometric-error guarantee. Desktop detail turns on at 3 px and off at 2 px; compact detail turns on at 3.5 px and off at 2.2 px. Between these thresholds the state is retained (hysteresis), avoiding rapid toggling at one boundary. At close views, preserving silhouette and authentic furnishings is more important than a raw triangle minimum.

### Adapt the fill budget, not movement

The app initially caps device pixel ratio at 1.4 desktop and 1.15 coarse pointer. When the frame loop accumulates eight slow qualifying gaps (>60 ms and <2000 ms, with decrement on other frames), it multiplies render scale by 0.8 down to 0.65 and resizes the render target. A change from 1.4 to 0.65 is about 21.6% of the previous pixel area at equal CSS size, but does not imply an equivalent increase in frame rate. This affects fill work, not geometry, collision bounds, texture source, input mapping or motion time. Background/hidden-style gaps do not directly trigger this downscaling. Static modal consoles suspend expensive background draws once the greeting settles.

The optional [stats.js monitor][stats] is mounted only when gameplay can show it and measures balanced begin/end frames; it is off by default, noninteractive and suspended for static UI. FPS gives fast feedback, but not GPU time, exact draw calls, memory, distribution of frame times, or a cross-device benchmark. In future performance comparisons, supplement it with frame intervals and geometry/resource measurements from the same renderer and same scene.

## Evidence

### An existing public single-view capture

![Existing Observatory public gallery view, a red crab facing the telescope and furnished viewing room beneath Saturn's rings](../gallery/observatory.webp)

**Existing single-view observation, not a before/after pair.** The [gallery receipt](../gallery/receipt.json) records actual public software-WebGL Chromium capture with a fresh unauthenticated context, 1280 × 800, camera FOV 54, position (0, 6.810947849775055, 12.95233236046904), quaternion (-0.24789998021308243, 0, 0, 0.9687856315049029), orbit time 19.3665, Low shadow quality with two 256² maps and FPS disabled. The original image was compressed to WebP; bytes 119142 and SHA-256 `8cca5f09e40986287437258a02060740c7639073da05167bdc7aae7f2deb71ef`. The receipt identifies the capture build by Worker SHA-256 `504d158f086b931fe344ecce5c0da013b71eed0171e7c1ba2daa8c0a210d27a5`; it does not establish the exact historical Git commit or a matched higher-tier image. Do not assign the screenshot the newer verified build commit or claim a visual delta.

A matched historical baseline at equal camera/time/settings is **unavailable**. Preserve this image as a reference and follow [evidence and review](evidence-and-review.md) for any future paired capture. Do not synthesize an old screenshot or use a private deployment.

### Deterministic comparison on the exact public source

The test [`distant-furnishings.test.mjs`](../../test/distant-furnishings.test.mjs) enumerates actual public shell and furniture geometry across all ten modules, verifies authored source/GLB hashes, physical transforms, no overlapping depth surfaces, proximity-based detail changes and disposal. It explicitly forces the full station's detail layers off/on. Natural public main [CI run 52690614411](https://github.com/futuroptimist/observatory/actions/runs/52690614411/job/163066243788) logged the following **geometry-audit counts**; they are neither rendered visible triangles per frame nor hardware draw calls.

| Actual station profile | Detail off: triangles / meshes | Detail on: triangles / meshes | Detail triangles removed when off |
| --- | ---: | ---: | ---: |
| Desktop | 131,352 / 188 | 154,102 / 233 | 22,750 (14.8% of on) |
| Compact | 113,433 / 188 | 136,183 / 233 | 22,750 (16.7% of on) |

Both forced states passed the actual depth-overlap assertions. This controlled, source-executed comparison establishes geometric work avoided by hiding detail, not a screenshot delta or frame-rate improvement. There is one deterministic test enumeration per profile/state, and no measured repeated performance distributions. Independent real browser qualification on this source completed the physical travel journey and 66 permitted network paths; the job did not collect frame-time or screenshot data for this chapter.

## Regression and acceptance

Run the existing tests with the pinned dependencies, then full ordinary qualification:

```sh
npm ci
node --test test/orbital-lighting.test.mjs test/graphics-preferences.test.mjs test/distant-furnishings.test.mjs
npm run qualify:site
npm run test:browser
```

For a later actual visual change, use two source checkouts and the same interaction route, viewport, orbit time/camera, quality tier, device pixel ratio, renderer version and hardware. Capture matched images with both map directions visible, close and distant views and a detail-threshold crossing. Compare at least three repeated runs per configuration after shader/texture warmup, with an equal fixed sample window. Log frame interval median/p95/p99 in ms, sample count, effective render scale, map dimensions, renderer.info draw calls/triangles (define whether the sky/shadow passes are included), browser/GPU/device and any thermal/power conditions. Treat FPS as secondary, not a service-level target. Examine actual contact shadows, acne, popping, depth and content readability, and compare device profiles. No fixed hardware-independent target is claimed by this article.

Existing tests exercise phase/visibility, opposite shadow direction and bounded map refresh, material-map preservation, device cap, local-storage failure, overlay lifecycle, real scene LOD, shell geometry and depth. A passing geometry count does not replace the actual browser, visual inspection or accessibility checks. Exact main had 194/194 ordinary tests, 602 strict depth/camera cases with zero exposed or unresolved pairs, 71 Worker routes and actual browser smoke 66 network paths, as the above job records. Retain those gates for any meaningful visual change. No additional rendered samples or benchmarks were produced for this article; baseline and timing evidence remain outstanding.

## Primary references

- Brent Burley, *Physically-Based Shading at Disney*, SIGGRAPH 2012, [Walt Disney Animation Studios course notes and PDF][burley]. A production material-model precedent; it is not an exact description of this engine.
- Hugues Hoppe, *View-dependent refinement of progressive meshes*, SIGGRAPH 1997, [author's publication and accompanying resources][hoppe]. View-dependent screen-space criteria motivate the simpler project heuristic.
- Three.js contributors, **r180** [MeshStandardMaterial][three-material], [LightShadow][three-shadow-source] and [WebGLRenderer][three-renderer] source, and the official [Shadows manual][three-shadows] (living documentation). Supports the renderer material model, shadow parameters, measurement and rendering costs. Use pinned source when the living manual differs.
- Ricardo Cabello and contributors, stats.js [project documentation][stats]. The public repository pins 0.17.0; supports what the optional frame monitor measures, not claims of GPU profiling.

## Review and limitations

The public code and previously qualified evidence establish a bounded rendering strategy, measurable geometry simplification and a real existing single view. They do not establish matched historical visual improvement, measured physical irradiance, benchmarked device performance, or calibrated color accuracy. Next useful evidence is a reproducible same-shot low/medium/high and near/far comparison on real desktop/mobile devices with measured frame intervals. New runtime techniques are separate work and require their own review.

[burley]: https://disneyanimation.com/publications/physically-based-shading-at-disney/
[hoppe]: https://hhoppe.com/proj/vdrpm/
[three-material]: https://github.com/mrdoob/three.js/blob/r180/src/materials/MeshStandardMaterial.js
[three-shadow-source]: https://github.com/mrdoob/three.js/blob/r180/src/lights/LightShadow.js
[three-renderer]: https://github.com/mrdoob/three.js/blob/r180/src/renderers/WebGLRenderer.js
[three-shadows]: https://threejs.org/manual/pages/shadows.html
[stats]: https://github.com/mrdoob/stats.js
