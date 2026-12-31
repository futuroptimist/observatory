# Graphics quality presets and independent effects

**Status: proposed design only.** This defines a common preference and evaluation
contract for twelve visual techniques. It adds no effect, renderer pass, asset,
benchmark, or setting to the running demo. Observatory is the first pilot; World
adoption is post-MVP and separately reviewed. Quality is a presentation choice,
not a gameplay rule.

## Problem and source baseline

“More realistic” is not an acceptance test. Specify the visual defect, the
technique that addresses it, the visual evidence and its cost on actual devices.
The [World rendering reference][world-catalog] catalogued the twelve techniques
named in a [short video][video] as a learning aid. The video is the origin of the
topic list, not an authoritative rendering implementation or benchmark. The
mechanisms below use primary references instead.

This proposal is grounded in [public Observatory main][obs-base],
Three.js **0.180.0 (r180)** and stats.js **0.17.0**, as pinned by the
[package](../../package.json) and [lockfile](../../package-lock.json):

- [Graphics preferences](../../src/graphics-preferences.js) currently persist
  `kepler-observatory:graphics-v1`, a version-1 record with `shadow: medium`
  and `fps: false` defaults. The requested desktop/coarse square-map side
  lengths are Off 0/0, Low 256/128, Medium 512/256, High 1024/512 and Ultra
  2048/512. Enabled profiles keep two maps; effective side length is the
  smaller of the profile target and the power-of-two floor of the renderer's
  reported maximum texture size. The existing helper defaults an invalid
  limit to 2048; this is not a capability measurement. The proposed pilot
  must probe the actual context before allocating novel resources. Neither
  a coarse pointer nor a large texture limit establishes GPU speed.
- [Orbital lighting](../../src/orbital-lighting.js) supplies separate Sun and
  Saturn directions, a bounded extended-source approximation, per-frame PCF
  shadow refresh and explicit disposal on profile changes. Off disables cast
  maps and the associated floor shadow overlay, not the lights.
- [Surface enhancement](../../src/surfaces.js) generates reproducible,
  hash-based noise and material patterns on the CPU; it adds a color map, a
  height/bump map and a roughness map where the material has no such authored
  map. This is not yet tangent-space normal mapping or Perlin noise.
  A read-only enumeration of all 14 tracked public GLB JSON chunks at this
  commit found 141 material declarations and zero normal, metallic-roughness
  or occlusion textures. This is source metadata, not a visual judgment or
  a count of runtime-generated maps. Scalar material roughness and the
  generated roughness maps remain real. The floor's higher-resolution 512px
  map alone uses anisotropy bounded by 8 and the renderer's actual capability;
  other generated families use 128px maps.
- [Renderer setup and frame loop](../../src/app.js) request antialiasing and
  use sRGB output, Three.js ACES Filmic (exposure 1.1), an original generated
  environment map and ordinary PBR lighting. Initial pixel ratio is capped
  at 1.4 desktop/1.15 coarse. Eight accumulated qualifying gaps (>60 ms and
  <2000 ms, excluding static modal screens and decrementing the count on
  other frames) multiply render scale by 0.8 down to 0.65. This actual
  source threshold is a fill-rate heuristic, not a hardware performance
  guarantee; it does not change physics or input. Inherent
  angle-dependent reflectance in the physical material is not another
  optional art effect. The existing environment reflection is not a planar
  reflected-camera pass. Emissive materials do not establish bloom, a
  translucency setting does not establish subsurface scattering, and fog
  elsewhere need not be volumetric.

See [rendering and performance](rendering-performance.md) for the existing
shadow, material, detail and fill-budget evidence. The proposal must first
reproduce that baseline unchanged on the same scene and device. An old gallery
image is not a matched benchmark.

## Settings contract

### Requested and effective quality

Provide one selector: **Potato, Low, Medium (default), High, Ultra, Custom**.
Each of twelve stable effect identifiers has its own On/Off control, independent
of the other eleven; effects with tunable cost also have a separately bounded
detail control (e.g. shadow tier, render-target size or sample count).
A named preset is an explicitly chosen full **requested** configuration; it
is not a device-detection mode:

- Selecting a named preset applies its versioned requested values atomically.
  Changing any individual effect or detail switches to Custom and changes
  only that entry. Selecting Custom alone keeps current values; even if they
  happen to match a named preset, Custom persists until the player explicitly
  chooses that preset. No hidden “Auto” override or cascading requests.
- Maintain requested and effective settings independently. Each effective
  entry reports active variant/cost, Off, not yet implemented, not applicable
  to this material/scene, device-limited, unavailable, or failed, with a
  short actionable reason. Display caps even on mobile. An unsupported
  requested On is not a passing active result; record the request if the
  control exists, show the actual inactive/safe variant and do not touch
  another requested effect. Do not offer a dummy working toggle for an
  unimplemented effect.
- Store only allowlisted booleans, the preset identifier/table version and
  bounded per-effect values in a proposed version-2 local graphics record.
  No arbitrary shaders, URLs, device fingerprint or account/session data.
  Migrate the actual v1 shadow and FPS preferences: default shadow Medium
  maps to baseline Medium, a nondefault shadow including Off becomes
  Custom with that exact shadow request, and preserve the FPS choice.
  Unknown/corrupt records use the current safe baseline and a visible
  recovery reason; storage denial leaves session controls working and
  reports that they will not persist. Never overwrite unknown data merely
  by reading it. Save only on explicit Settings actions.
- Reset **graphics** restores the current default Medium values and clears
  graphics overrides only. The FPS instrumentation choice remains separate,
  as do controls, HUD, motion/accessibility settings, position, camera,
  inventory, saves, travel and quest progress. Named presets and reset are
  never a request to modify host game state.
- Existing users must not discover new heavier effects enabled just because
  a patch or a preset table changed. Use a new preset-table version only
  after measured qualification and explicit adoption; preserve the old
  requested vector on migration as Custom when needed. Medium for the first
  pilot is exactly the existing baseline, not an aspirational list of all
  future effects.

### Target preset recipe for review

The following is a proposed target requested-vector matrix, not current UI,
measured performance or permission to activate features. When individual
effects are implemented, qualified and accepted, make them available one at a
time. Until then a proposed On row remains reported as not implemented.
Medium preserves today's active detail on eligible materials and current
shadow/ACES settings. High and Ultra are intentional opt-ins: their eventual
On entries must pass each device's measured capability and performance gate.

| Effect identifier | Potato | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- | --- |
| `proceduralNoise` | Off | Off | On | On | On |
| `normalMapping` | Off | Off | Off | On | On |
| `roughnessMapping` | Off | On | On | On | On |
| `ambientOcclusion` | Off | Off | Off | On | On |
| `softDirectionalShadows` | Off | On (Low) | On (Medium) | On (High) | On (Ultra) |
| `subsurfaceScattering` | Off | Off | Off | On | On |
| `planarReflections` | Off | Off | Off | On | On |
| `waterCaustics` | Off | Off | Off | Off | On |
| `fresnelEnhancement` | Off | Off | Off | On | On |
| `volumetricFog` | Off | Off | Off | Off | On |
| `emissiveBloom` | Off | Off | Off | On | On |
| `acesToneMapping` | Off | On | On | On | On |

Custom starts from the current requested vector. Potato deliberately requests
all twelve Off, bypasses the corresponding optional allocations and passes
and retains the simplest readable geometry, lights, color, material factors
and correct display encoding. It is not “Ultra with a small canvas”; no
silent upgrading, opportunistic new effect or hidden preset substitution is
allowed in Potato. Explicitly choose any individual effect to become Custom.
Low may prefer an inexpensive eligible texture map over another render pass.
Retain the baseline render-scale behavior for Medium; propose separately
measured lower render-pixel ceilings for Potato and Low, and only raise
High/Ultra resource budgets after actual evidence. Show the effective pixel
ratio and other runtime caps. Quality may reduce effective cost within a
requested profile under pressure, with an indicated reason; it must not
silently rewrite preferences or turn an Off request On.

### Capability, lifecycle and accessibility

Probe the existing renderer's real context, precision, texture and
renderbuffer limits, render-target formats, depth support and framebuffer
completeness (small bounded test allocations where needed). Require usable
shader compilation and a representative render, not just an extension name.
Use current device/canvas dimensions to bound memory and passes; do not infer
hardware class from UA, touch support or a user-provided machine name.
The [WebGL 2 specification][webgl] defines the resource and context boundary;
it is not a device performance rating. r180 is the implementation authority.

Allocate a pass/variant lazily only when both requested and supported in
an applicable scene. Inactive effects skip their work and dispose exclusive
targets, textures, materials/program variants or listeners when appropriate.
Reference-count genuinely shared immutable resources; disabling a map on one
material must not destroy it for another. Repeated toggle, resize, route switch,
background/resume, context loss and remount cannot stack composers, listeners,
animation loops or contexts. Invalidate outstanding async work on generation
change, restore only the latest valid settings on a fresh context, and keep
resource/visibility fallback bounded. On a failed probe or allocation, use a
reviewed lower-cost variant or Off with reason, or an accessible static/text
fallback if a usable context cannot be established. Never use another
backend or unsupported format silently just to claim an effect passed.

Settings must remain operable via keyboard, touch and gamepad-equivalent
navigation, with visible/easy-to-read labels, focus, requested and effective
status and reset. No quality level may remove essential HUD, navigation cues,
text contrast, collisions, surface silhouettes, authorized item identity or
input functionality. Respect reduced motion: prefer static or reduced-motion
noise/caustics/fog rather than altering game time or camera controls.

## Twelve scoped technique proposals

“Off” removes the named optional contribution only. A source-authored texture,
core physical reflectance, authored base color or a different effect is not
silently removed or rewritten. Where current generated maps share a texture,
decouple the controls before claiming independence: for instance, the
procedural-noise switch controls its contribution, while roughness-map sampling
has its own switch and a scalar fallback. A correlated input can legitimately
affect the combined image; it must not change another requested setting.

| Technique | Pilot, On behavior | Off or unavailable behavior | Concrete evidence and limit |
| --- | --- | --- | --- |
| Procedural noise | Preserve the existing deterministic CPU-generated material variation where appropriate; test a bounded repeatable field on floor tiles/weathering, with explicit seed, UV scale and anti-aliasing. See Perlin's [Improved Noise][noise]; the current hash is not his algorithm. | Authored color/texture unchanged; bypass optional generated grain/height/noise layer. A related map can still use a qualified non-noise pattern or scalar, with explicit applicability. | Same seed and pixels on repeat, neighboring tile seams and stable near/far/moving camera; generated bytes, mip allocation and cost. Never disable simulation or geometry. |
| Normal mapping | Original tangent-space normal map on a known scuffed metal or wood surface, preserving UVs/tangents and signed channel convention ([glTF][gltf], [r180 standard material][standard]). | Do not sample the optional normal map; retain the geometric shading normal and independent existing bump detail where requested. Do not call height/bump or vertex displacement a normal map. | Fixed grazing/light-angle pairs, no silhouette or collision change, verified UV convention, same geometry and independent roughness state. |
| Roughness mapping | Preserve original scalar/factor and use a linear roughness map on eligible materials; distinguish matte textile and polished controls ([glTF][gltf], [r180 standard material][standard]). | Use the material's existing authored scalar/factor, not a generic shiny replacement; preserve the unaffected metalness channel if packed together. | Several fixed light/view angles, same base color/metalness, specular width and no gamma misuse; shared texture lifetime verified. |
| Ambient occlusion | On applicable contacts, prefer a bounded original baked AO map at first; only evaluate screen-space AO separately if scene evidence warrants it. AO reduces indirect contribution, not direct-light energy ([glTF][gltf]). | No added AO sample or screen-space pass; no claim that pigment already baked into artwork is reversible. Keep shadow and material states. | Contact crevices and open highlights, test direct lighting not darkened, no double-darkening with baked and screen-space AO; camera edge/disocclusion test for dynamic variants. |
| Soft directional shadows | Two actual moving celestial-source maps, existing PCF filter and bounded tier profile; later tune only with contact/penumbra evidence ([r180 LightShadow][shadow], existing rendering chapter). | Existing Off path: no cast maps or associated floor overlay; Sun/Saturn light and illumination remain. Device cap lowers map resolution, not arbitrary refresh cadence. | Both opposing moving directions and feet/corners, correct current geometry, no acne, detached shadow or stale frame; dimensions, passes and actual map disposal. A filtered shadow map is not physically exact area-light transport. |
| Subsurface scattering | Test a material-specific cheap diffusion/translucency approximation on original foliage or a small synthetic translucent material coupon. Jensen et al.'s [subsurface light transport][sss] explains the effect. | Ordinary opaque/qualified surface material (or its independently approved transmission behavior); no optional scattering pass. Never turn general transparency/transmission into a claim of real subsurface scattering. | Backlit/front-lit same coupon; verify controlled coloration/motion through shadow boundaries, no leaking through opaque solids, and material-specific eligibility. Do not introduce an unrelated player-skin or asset change. |
| Planar reflections | One bounded reflected camera and render target for a finite original mirror or genuinely planar sample; the [r180 Reflector][reflector] is a candidate, not already installed in the app. | Omit the reflected-camera pass and target; retain existing environment-based reflectance and physical Fresnel. Label nonplanar moving waves as ineligible for a single global reflection plane. | Known reflected geometry and symmetry at a fixed plane, clipping/occlusion, no recursion/self-render, pass counts and target resize/disposal. |
| Water caustics | Original synthetic shallow-water test patch (only if applicable; no claim of existing scene water), inexpensive bounded refracted-light concentration approximation. See [GPU Gems water caustics][caustics]. | Stop optional patterned caustic sampling/animation; keep the water geometry, normal surface lighting, waves and unrelated navigation. No pattern through dry surfaces. | Fixed overhead light, underwater depth and moving surface, plausible bright patterns only on intended receivers; off and reduced-motion states; no unnecessary work in dry rooms. |
| Fresnel enhancement | An individually controlled, bounded optional artistic edge-reflectance accent on appropriate glass/water, motivated by the angle dependence described in [PBRT][fresnel]. | Remove only the additional accent; **never** disable the inherent PBR Fresnel term or replace the surface BRDF with an unphysical flat response. | Front and grazing angle pairs, normal convention, no blown rim or double counting, preserve base material and ordinary reflectance. |
| Volumetric fog | Small, explicit bounded participating medium in an appropriate room/lighting fixture. Evaluate a low-step depth-aware integration; [PBRT volume scattering][volume] explains the underlying absorption and scattering. | No volume integration or allocated pass. Existing intentionally approved inexpensive distance fog, if present in that scene, remains an independent baseline, and is labeled distance fog rather than a volumetric pass. Vacuum is not a universal fog source. | Backlit depth layers and occlusion test, no beams through solid walls or obscured signs, bounded steps and target dimensions, temporal/reduced-motion stability. |
| Emissive bloom | Selectively blur bright scene-linear highlights around original small indicator lamps; evaluate [r180 UnrealBloomPass][bloom] and one output transform. This is image glare, not a new light that casts shadows. | Skip the bloom passes/targets while keeping emissive material intensity and any actual lights unchanged. Do not use a blur of HUD or labels as a fallback. | Fixed exposure, low and high luminance samples, edge spread and no double-tone-mapped image, readable UI and threshold isolation. |
| ACES-style filmic tone mapping | Preserve current r180 `ACESFilmicToneMapping`, exposure 1.1 in the initial Observatory pilot, with one output encoding. [r180 shader][tone] is an engine approximation derived from ACES-related work; [Academy ACES output transforms][aces] are not what this demo implements. | Explicitly select a reviewed non-ACES alternative (candidate r180 Neutral for a bounded linear-light comparison); keep correct display color encoding, material lighting and exposure independently controlled. No hidden second tone transform with postprocessing. No pretend ACES Off while the same shader remains active. | Same HDR-like scene and exposure, grayscale ramp and color swatches, bright highlight/detail and dark readability; if a composer is added, validate [r180 OutputPass][output] or equivalent sole transform. No HDR-display/color-calibration claim. |

Scope one testable visual application per effect and one owner-reviewed
implementation at a time. Not every room, camera or material needs each
effect, especially the physically inapplicable ones. The isolated public
synthetic fixtures are prospective work, not new assets in this document.
If a requested algorithm proves too expensive or inappropriate for this app,
state its actual variant/limitations and preserve the separately controllable
Off state rather than silently replacing another effect.

## Measurement and visual acceptance

Follow [evidence and review](evidence-and-review.md). Each future effect
implementation must collect **matched, original** Off/On evidence before
claiming benefit, then verify the combined applicable preset. Keep the budget
and acceptance rule reviewable before starting the trial.

1. Pin public base/candidate commits, exact asset hashes and dependency/browser
   versions. Use only the standalone synthetic scene and original test assets.
   Fix the camera pose, FOV/projection, orbit/time/seed, light directions,
   animation phase, exposure (including alternate tone mapping tests), CSS and
   draw-buffer dimensions, render scale, motion setting, scene load and input
   trace. Hold all other requested/effective effects and budget knobs fixed.
   Inspect near/far and the relevant light/orientation views; store paired
   screenshots with original bytes, SHA-256, exact settings and descriptive
   alt text. Existing gallery capture is single-view historical evidence,
   not an invented matched “before.”
2. For each effect, measure a matched Off/On pair on each relevant real device:
   at least a modest/older device, a representative phone/tablet with touch
   and a stronger desktop. Document the broad device/browser, CSS/drawing
   buffer size, refresh rate, power/thermal conditions, quality request and
   effective settings; do not export raw fingerprinting or account data.
   Software WebGL/headless and responsive emulation are separate functional
   evidence, not representative GPU or physical-device proof.
3. Use an identical, predetermined warmup (e.g. 10 seconds plus settled
   texture/shader load) and fixed active sampling window (e.g. 30 seconds)
   for at least three alternating Off/On repetitions per device. Allow
   comparable cooldown; record throttling, interruptions and invalid samples,
   do not cherry-pick best FPS. Repeat actual gameplay movement/travel and a
   fixed-camera reference. For interactive preset measurements keep the
   same policy; do not confuse an adaptive pixel-ratio change with a measured
   effect delta. Freeze the effective scale during the one-effect experiment,
   then separately test real dynamic cap/resize behavior. Record counts and
   individual trial results; report p50/p95/p99 frame intervals (ms), maximum,
   frames over the predeclared budget, and actual rendered-frame count.
   Do not silently exclude ordinary long frames.
4. Record both CPU and GPU time when measurable. Use monotonic
   `performance.now()` ([W3C High Resolution Time][clock]) around scene update
   and around render submission, with named boundaries, and active frame-loop scheduling intervals (not proof of physical display
   presentation); CPU submission is not completed GPU render time. Where supported, use asynchronous
   [EXT_disjoint_timer_query_webgl2][gpu-timing] results for total GPU work and
   non-overlapping isolated passes in separate profiling runs, convert
   nanoseconds to ms, poll later frames and exclude disjoint, lost or invalid
   queries. Do not stall with `gl.finish()` or equate a CPU timer with GPU time.
   Report GPU timing unavailable (and count invalid samples) when unsupported.
5. Measure per-frame draw calls, triangles/points, pass count, shader/program
   variants and geometry/texture allocation counts from
   [r180 WebGLRenderer.info][renderer]. For a multi-render measurement use
   `info.autoReset = false` and `info.reset()` once before the complete frame,
   accumulating across sky, shadows, reflections, volume, bloom and final
   output rather than resetting between subpasses; restore the normal setting
   after profiling. Record both
   whole-frame totals and relevant pass costs, and post-toggle idle resource
   counts to catch leaks. For memory, record live Resource/geometry/texture
   counts, allocated buffer sizes and estimated texture/render-target bytes
   from actual dimensions, pixel formats, mip levels, attachments and
   multisample counts. An estimate is not measured VRAM; separate any
   browser/OS profiler's actual memory observations and unavailable metrics.
   Sample baseline, post-warmup, peak and repeated toggle/unmount recovery.
6. Measure user-visible load cost separately: fresh local HTTP/cache context
   on the same build/device vs repeated warm load, exact asset/runtime bytes,
   time from route/mount start to first usable frame and actually responsive
   controls, decoding, texture upload and first-use shader/target setup.
   Use bounded monotonic markers and [Resource Timing][resource-timing] where
   available, and distinguish known file bytes from reported transferred
   bytes or cache hits. No external asset fetches, private deployment or
   credentials. Record compilation/first-toggle hitch separately from steady
   state.
7. Report the per-device median of trial distributions, deviations and
   absolute/relative Off→On deltas for CPU/GPU, frame intervals, draw/triangle
   totals, resource/memory estimate and load. For Zero/Unavailable denominators,
   report the absolute change/status, not a percentage. Compare each effect
   against a budget and visual rubric agreed for that device and preset before
   measurement. A 60 Hz frame interval is approximately 16.67 ms and 30 Hz
   approximately 33.33 ms: these are arithmetic reference points, not measured
   project targets. A quality tier that fails its agreed budget is held,
   explicitly reduced/capped with another accepted trial, or unavailable.
   Do not average away a worse phone or hide a failed implementation.

For combined presets, repeat exact matched Medium baseline and Potato/Low/
High/Ultra/Custom comparisons on the same devices and scenes. Check expensive
interactions (e.g. reflection plus bloom/volume, noise plus roughness), peak
allocation, and toggling back to Off. No benchmark data or new matched images
exists in this proposal.

## Regression and staged adoption

Before any renderer change: prove the v1 migration, named preset determinism,
every effect's exact independent requested state, Custom retention, reset
isolation, storage failure, unknown versions/values, device capability and
failed-render handling with focused deterministic tests including negative
controls. For each effect, exercise actual eligible/on/off/ineligible and
failed allocation paths, verify inactive work is absent, catch repeated
toggle leaks, and capture the proposed visual case. Include physical device
controls, narrow/responsive layout, reduced motion, navigation, context
loss/recovery, fallback and mandatory public source/ordinary/strict
geometry/Worker/browser qualification. Preserve existing tests and gates;
a source-only test or missing GPU measurement is not physical-device evidence.

Adopt in Observatory first as individually reviewed changes. Keep the current
default intact until the preset controller is qualified; preserve source
provenance, no account or non-public data. Subsequent visual updates have
their own evidence and acceptance; this contract does not introduce them.

Transfer the stable effect IDs and requested/effective semantics to World
**after the standalone MVP**, not as a new MVP blocker. The reviewed
[World main][world-base] already uses ACES filmic exposure 1.13, separate visual
ocean noise/foam and distance fog; neither that fog nor the ocean establishes
the new volumetric fog, global planar reflection or caustics effects. Keep
existing accepted waves, reveal, navigation and physical interactions intact.
The proposed [read-only embeddable package][world-package] is a separate
upstream boundary, not an already merged/distributed host integration. A
future preference API must be explicitly supplied by the host or its route
adapter, never a module-import storage/DOM/GPU effect. Keep mounts isolated,
dispose allocations per owner, preserve text fallback and authorized
read-only quest snapshots. An independently bounded compact viewport must
not duplicate gameplay state or consume a full-scene Ultra budget by default.

## Primary references

- Ken Perlin, *Implementing Improved Perlin Noise*, GPU Gems (2004),
  [author's chapter][noise]; mechanism and bandwidth/quality trade-offs.
- Khronos Group, [glTF 2.0 Specification][gltf], pinned Three.js **r180**
  [MeshStandardMaterial][standard], [LightShadow][shadow] and
  [WebGLRenderer][renderer]; material-map conventions, actual engine and
  profiling interfaces.
- Henrik Wann Jensen, Stephen Marschner, Marc Levoy and Pat Hanrahan,
  *A Practical Model for Subsurface Light Transport*, SIGGRAPH 2001,
  [author's publication page][sss]; distinction between surface and
  subsurface transport.
- Juan Guardado and Daniel Sánchez-Crespo, *Rendering Water Caustics*,
  GPU Gems (2004), [NVIDIA chapter][caustics]; real-time approximation and
  receiver geometry.
- Matt Pharr, Wenzel Jakob and Greg Humphreys, *Physically Based Rendering*,
  4th ed. (2023), [Specular Reflection and Transmission][fresnel] and
  [Volume Scattering Processes][volume]; reflectance and participating media,
  not a claim to implement that offline path tracer.
- Three.js contributors, r180 [Reflector][reflector],
  [UnrealBloomPass][bloom], [tone mapping shader][tone] and
  [OutputPass][output]; exact potential engine implementations.
  Academy Color Encoding System (ACES) documentation,
  [Output Transforms][aces] (ACES 2 documentation), for the distinction
  between the engine approximation and a complete rendering/display transform.
- Khronos Group, WebGL 2.0.0 specification editor's draft (2017) [WebGL][webgl]
  and [GPU timer query extension][gpu-timing] revision 4 (2023);
  context/resources, asynchronous, potentially disjoint GPU timing.
  W3C, [High Resolution Time Level 2][clock] (Recommendation, 2019)
  and [Resource Timing][resource-timing] (Candidate Recommendation Draft,
  2026; check current browser support), for timing boundaries and actual
  resource observations.

## Review and limitations

Only current public source and the GLB metadata enumeration are observations
here. All twelve individual controls, preset mappings, capability probes,
benchmark collection and matched future visual changes are proposed
acceptance requirements. No renderer implementation, new screenshot, GPU
measurement, asset, publication, World package change or readiness claim
follows from this design. Review the contract and scope, then qualify one
effect at a time with the stated evidence.

[world-catalog]: https://github.com/democratizedspace/world/blob/7ac5a3ffe67f3aa3ee7014326ad05aa20dc0a27d/docs/design/rendering-techniques-reference.md
[video]: https://www.youtube.com/watch?v=FGpDUv2Lark
[obs-base]: https://github.com/futuroptimist/observatory/commit/bebb52e27d9c089e8e5511b30dba1d82a7e6331a
[world-base]: https://github.com/democratizedspace/world/commit/7ac5a3ffe67f3aa3ee7014326ad05aa20dc0a27d
[world-package]: https://github.com/democratizedspace/world/pull/34
[noise]: https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-5-implementing-improved-perlin-noise
[gltf]: https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
[standard]: https://github.com/mrdoob/three.js/blob/r180/src/materials/MeshStandardMaterial.js
[shadow]: https://github.com/mrdoob/three.js/blob/r180/src/lights/LightShadow.js
[renderer]: https://github.com/mrdoob/three.js/blob/r180/src/renderers/WebGLRenderer.js
[sss]: https://graphics.ucsd.edu/~henrik/papers/bssrdf/
[caustics]: https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-2-rendering-water-caustics
[fresnel]: https://pbr-book.org/4ed/Reflection_Models/Specular_Reflection_and_Transmission
[volume]: https://pbr-book.org/4ed/Volume_Scattering/Volume_Scattering_Processes
[reflector]: https://github.com/mrdoob/three.js/blob/r180/examples/jsm/objects/Reflector.js
[bloom]: https://github.com/mrdoob/three.js/blob/r180/examples/jsm/postprocessing/UnrealBloomPass.js
[tone]: https://github.com/mrdoob/three.js/blob/r180/src/renderers/shaders/ShaderChunk/tonemapping_pars_fragment.glsl.js
[output]: https://github.com/mrdoob/three.js/blob/r180/examples/jsm/postprocessing/OutputPass.js
[aces]: https://docs.acescentral.com/system-components/output-transforms/
[webgl]: https://registry.khronos.org/webgl/specs/2.0.0/
[gpu-timing]: https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/
[clock]: https://www.w3.org/TR/2019/REC-hr-time-2-20191121/
[resource-timing]: https://www.w3.org/TR/2026/CRD-resource-timing-20261211/
