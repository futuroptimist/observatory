# Skylight camera flight: curvature-aware timing and reversals

This is a corrective camera-motion study, following the [motion quality rubric](motion-quality.md) and the shared geometry and coordinate contract in [physical modeling and interactions](physical-modeling-interactions.md). It concerns the roaming camera's entry to and return from the actual Observatory skylight aperture, not the cabin or tether vehicle's motion. The immutable public baseline is [bebb52e27d9c089e8e5511b30dba1d82a7e6331a](https://github.com/futuroptimist/observatory/commit/bebb52e27d9c089e8e5511b30dba1d82a7e6331a); the pre-change source function is retained as the fixed-duration regression reference in [skylight-camera.js](../../src/skylight-camera.js).

The previous 1.6 s shot covered a rounded lift/traverse/descend path using one global arc-length fraction. Tight corners and restarting from a rendered position with zero incoming speed produced high sampled virtual acceleration even when position continuity alone passed. Its raw elapsed clock could also skip large portions after dropped frames. The new production controller maintains a continuous, clearance-aware trajectory: smoothly overlap height and lateral channels, delay lateral acceleration until the camera is above the equipment envelope, and choose timing from conservative quintic channel derivative bounds and optical angle/FOV demand. Short paths need not spend a fixed 1.6 s in flight. A direct vertical trajectory or a diagonal wholly above the equipment envelope does not need the elevated corridor.

- The virtual translation budgeting inputs are 12.5 m/s peak speed and 65 m/s² peak acceleration for an uninterrupted segment. Angular speed/acceleration inputs are 2.05 rad/s and 5.5 rad/s²; FOV slew/acceleration inputs are 55°/s and 180°/s². These scene-scale animation budgets are design choices, not human comfort or spacecraft safety limits.
- The 75 ms visible clock cap matches the app frame integration cap; hidden intervals and excess wall-time debt are discarded. The lateral threshold includes one maximum frame-displacement margin above 5.5 m. This additionally keeps adjacent rendered samples above the equipment envelope during horizontal motion even with dropped frames.
- A direction reversal smoothly brakes the clock of the existing safe curve over at most 450 ms and replans from the resulting resting pose, rather than zeroing an incoming nonzero camera velocity or extrapolating into new geometry.
- A deliberate changing target (including user aim, lens or resize) has a shorter 250 ms brake. A bounded, eased optical correction can start during that brake without changing translation; subsequent requests coalesce and the next segment settles to the latest target. The angular correction fixes one world-relative quaternion delta at the brake endpoint; choosing the shortest arc again against a moving orientation can flip direction at 180°. Optical motion may settle sooner than the remaining position route rather than delaying a requested aim change for the entire shot.
- The stable scope aperture, allowed target framing, lens and movement mappings remain unchanged. Reduced Motion preserves immediate entry/exit. Regular roaming camera controls outside flight are unchanged.

## Before/after source traces

The [flight regression](../../test/skylight-flight.test.mjs) executes the actual app view, transition update and toggle functions with actual Three.js cameras, compares the exact legacy source helper, and uses the original Observatory GLB for opaque triangle ray tests. This is a deterministic camera/geometry fixture, not a browser render, physical-device result or subjective comfort assessment.

Default initial positions are taken from the actual app camera setup for each viewport aspect; both use the same scope eye and neutral aim. At a fixed nominal aspect, entry keeps the existing wide FOV. At 30/60/120 Hz respectively:

| Aspect | Metric | Legacy | Candidate |
| --- | --- | --- | --- |
| 1.6 desktop | Peak translation acceleration (m/s²) | 416.83 / 505.14 / 552.63 | 18.54 / 18.57 / 18.58 |
| 1.6 desktop | Peak translation speed (m/s) | 20.43 / 20.44 / 20.45 | 9.77 / 9.77 / 9.77 |
| 1.6 desktop | Peak angular speed (rad/s) | 3.58 / 3.59 / 3.59 | 1.69 / 1.69 / 1.69 |
| 0.462 portrait | Peak translation acceleration (m/s²) | 547.28 / 654.20 / 724.55 | 19.29 / 19.35 / 19.35 |
| 0.462 portrait | Peak translation speed (m/s) | 23.07 / 23.09 / 23.09 | 9.19 / 9.19 / 9.19 |
| 0.462 portrait | Peak angular speed (rad/s) | 3.58 / 3.58 / 3.59 | 1.54 / 1.54 / 1.54 |

The representative desktop duration is 3.40 s and portrait about 3.73 s, versus 1.60 s. This is a deliberate timing tradeoff: do not arbitrarily minimize virtual acceleration by making the shot sluggish. At 120 Hz the projected opposite-target's peak motion over consecutive in-frustum sample pairs fell from 5.62 to 2.80 normalized-device-coordinate units/s (desktop), and 5.87 to 2.61 (portrait). This samples only one target while in frame, not the full screen-space optic flow. The target finishes centered at neutral scope in both aspects and the aimed/magnified case remains within its existing aperture limits.

Early, middle and late reversals, repeated actual toggles with 31 live aim/lens edits, irregular visible frames including 1 s stalls, hidden/rebased clocks and immediate Reduced Motion all have dedicated tests. The 60 Hz combined resize/aim/lens change shows a 0.1° visible FOV response within 100 ms while the trajectory brakes, and a target-directed optical correction during the brake; it then reaches the latest target. The sampled retarget peak acceleration (68.61 m/s²) is allowed to exceed the uninterrupted budget because the conservative clock brake adds its own acceleration. Actual original-mesh default forward/return camera rays intersect no opaque triangles. The clearance measurement is a center-path and existing equipment-envelope check; it is not a swept lens-body collision proof for arbitrary scene geometry.

A separate deterministic 120 Hz antipodal input stress case holds position fixed while the desired angle crosses the shortest-arc boundary. The actual earlier moving-base correction reproduced 327.95 rad/s² peak angular acceleration; the fixed world-relative correction measures 11.93 rad/s², and reinjecting the moving-base branch yields 330.38 rad/s² and fails the gate. This is a production-controller mathematical stress fixture, not a claimed rendered scene. The injected old 1.6 s trajectory, fixed-duration candidate, direct below-clearance diagonal, and discontinuous velocity reset also fail the relevant regression assertions. The previously cleared source aperture and fixed-duration mathematical tests remain separately exercised.

~~~sh
node --test test/skylight-camera.test.mjs test/skylight-flight.test.mjs test/hud-action-contract.test.mjs
npm run qualify:site
npm run test:browser
~~~

## Visual acceptance remains separate

There is no new matched screenshot/clip or physical phone test in this study. Actual browser flight, visibility and hit testing still require the ordinary hosted gate; for a visual-quality claim, capture paired sequences at fixed aspect, camera start, input, renderer and simulation conditions, with the real scene, according to [evidence and review](evidence-and-review.md). Inspect the transitions and reversals in motion, not just a quiet end frame. Document any remaining timing or framing issues without loosening the numerical constraints. The owner-private preview and actual release/deployment are separate from this public source change.
