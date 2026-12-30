# Physical modeling and interactions

## Problem and context

A believable small world needs a coherent physical contract: a door should lead through the actual aperture, a moving cabin should meet the floor at either end, a character should grasp a real object rather than pose a claw near it, and a distant room should remain the same place. A visual sense of scale is not enough if collision, coordinates and interaction models disagree.

This chapter examines [public source commit 4802e4b4adfd5d6c472da8a8c98b816d7e2f6cbb](https://github.com/futuroptimist/observatory/commit/4802e4b4adfd5d6c472da8a8c98b816d7e2f6cbb), tree 8247fee43f039531dc8754373d4d945261172af8, with Three.js 0.180.0 and original Blender 4.3.2 authoring. It describes an educational, authored simulation and geometry tests, not a pressure-vessel design, flight system or human-rated safety analysis.

## Technique and alternatives

### One coordinate contract for rooms, routes and apertures

The ten rooms form two five-room caps. The [canonical portal registry](../../src/station-cap-topology.js) supplies nine reciprocal edges (eighteen directed boarding routes); only the tether connects the caps. [Physical layout](../../src/station-physical-layout.js) places each room at one rigid, tangent pose with right/up/forward basis and unit quaternion. For a room-local metre coordinate p, the world position is **P = origin + right·p.x + up·p.y + forward·p.z**. The inverse uses dot products with the orthonormal basis; directions omit translation. Geometry is authored with the floor at local y=0; gameplay's logical deck heights are 0 and −5 m. The two nominal radial layers used for room poses are 200 and 205 m; do not apply the logical offset twice.

The scene uses metres. The rotation axis is parallel to Z through (0, 200, 0) m; the two radial datum points are 400 m apart. Up points towards the chosen center at each room and reverses across the opposite cap. Pose construction uses distance to the reference *point* for tangent room layers; the centrifugal calculation below uses distance to the *spin axis*. They are distinct modeling choices, not an exact gravity field normal to every off-axis floor.

A portal's gameplay point, outward direction, physical hatch threshold (0.78 m farther outward), and cabin axis (0.8 m above the threshold) generate the same docking frame. A 4 m cabin has its dock center 2 m beyond the aligned threshold. Station hatches swing into the room; opposed pod leaves swing into the cabin. Pressure wall spans cut genuine sleeve openings rather than drawing a door on a solid wall. Read [geometry](../geometry.md), [physical hatch](../../src/physical-hatch.js) and [physical transit cabin](../../src/physical-transit-cabin.js) together when changing an aperture.

Maintaining independent decorative sockets, waypoint lists and doorway meshes is fragile: each may look correct separately yet disagree when the actor travels. Derive geometry, path and arrival from the same portal definition.

### Collision-aware interactions and controlled mechanisms

[Module movement](../../src/station-modules.js) checks circular/rectangular room bounds, obstacle footprints and dock-pocket exclusions. The default horizontal player radius is 0.50 m. Manual movement uses axis-separated checks over substeps no larger than 0.12 m of requested displacement, with frame integration capped at 0.075 s. [Auto-walk](../../src/auto-walk.js) uses A* over a 0.25 m grid with conservative 0.60 m grid clearance, diagonal corner checks and segment legality samples spaced no more than 0.04 m. Straightening a path requires the same legality check. [Hart, Nilsson and Raphael (1968)][astar] explain heuristic graph search; this finite grid is not an exact continuous-space motion planner.

The passenger mechanism checks both approach and destination routes using that navigation contract; invalid endpoints or unavailable paths reject the physical transfer. Through-car traversal is an authored aligned sequence, not arbitrary walking into a disabled collider. The rigid leaves turn through 90° around vertical hinges; 2.90 m opening width, 1.98 m height and 0.053 m leaf thickness are authored quantities. Actual room triangle tests check a conservative crossing volume in each hatch-local frame: x=[−1.27, 1.27], y=[0.055, 1.48], z=[−1.42, 2.20] m. Transparent materials are excluded in this particular opaque-solid corridor test. The choreography closes both hatches before travel and releases the claw before stowing the rail. The ordinary walking footprint and these mechanism checks do not amount to a general motor torque, emergency reversal, arbitrary obstruction detection or full rigid-body contact solver.

![Public gallery scene of a crab in the Crew habitat beside a pressure hatch and open approach space](../gallery/crew-habitat.webp)

**Existing public single-view observation.** The room view illustrates a physically located hatch and fixed-scale furniture; it does not prove collision-free motion. The [gallery receipt](../gallery/receipt.json) records 832 × 520 canvas capture, local actor position (1.8, −3.7) m, camera position (1.8, 6.810947849775055, 4.552332360469039) m, quaternion (−0.24789998021308243, 0, 0, 0.9687856315049029), FOV 54°, orbital time 85.581 s, shadows Off. WebP SHA-256: 08748ec5be27ae532659800cbbb318fc7926c0d12c71dd219c4a507e31545168 (49,708 bytes). The receipt retains original PNG identity and effective graphics settings; the capture build is identified by Worker digest, not an exact Git commit.

### Cabin path, attitude and gripping constraints

The authored guide uses straight terminal segments of 4.25 m, longer than the cabin, and smooth cubic curves between docking neighborhoods. A cumulative arc table maps travel fraction to sampled centerline position; the reverse route shares the samples in reverse. The local pressure radius is 2.34 m with a conservative 2.58 m clearance envelope. For curve derivatives r′ and r″, the bend radius is R=|r′|³/|r′×r″| (metres here). A rigid segment of half-length L along that bend has approximate sagitta R−sqrt(R²−L²). These estimates help evaluate fit; actual bounds and mesh checks are additional requirements. A smooth curve alone does not prevent intersection.

The axial guide separates the sealed cabin's attitude from translation: two terminal bends and a straight central section connect the caps. Guided travel measures 433.533 m including bends; 400 m is the nominal radial-datum separation, not track length. The guide rail has 170 mm radius and the collar has 180 mm inner radius. A gimbal aligns the actual bearing to the guide tangent while the cabin rotates independently; tests check its orientation and center position.

[Crab rig](../../src/crab-rig.js), [transit pose](../../src/crab-transit.js) and [passenger sequence](../../src/physical-passenger-sequence.js) link the named rigid-part character to the cabin. Pose curves rotate hips, knees, arms and pincers about explicit joint pivots. The original gameplay actor stays visible and keeps its parent during transfer. The calibrated left claw holds opposed surfaces close to one 26.7 mm radius rail; the handle retracts only after release. The code checks transformed actual foot vertices against the floor and corrects below-floor contact with a 0.5 mm offset when needed. At low g the authored pose raises all six feet while retaining the grip. An isolated transit fixture clones the original GLB for independent tests; gameplay does not create a replacement passenger.

This is kinematic choreography, **not** solved grasp force, friction, biomechanics or unconstrained motion in microgravity. The nine visible stages are approach, walk-in, grasp, secure, travel, dock, release, walk-out, settle. A quintic ease 6t⁵−15t⁴+10t³ shapes selected curves. The 175 ms maximum visible playhead advance is a quarter of the shortest 700 ms stage: it discards long-frame debt rather than jumping through unseen door states. The 5–18 s travel timing intentionally compresses the route and is not a validated speed, acceleration or jerk profile. See [motion quality](motion-quality.md) for separate review of trajectory continuity, framing and perceived weight.

### Distinguish spin gravity from the orbital sky

Radial acceleration in uniform circular rotation is **a = ω²r**, with r in metres and ω in radians/s. For reference gravity g₀=9.80665 m/s² and nominal radius 200 m, [rotation physics](../../src/rotation-physics.js) chooses ω=sqrt(g₀/200). Source-derived quantities:

| Quantity | Value |
| --- | ---: |
| Angular speed | 0.221435 rad/s |
| Spin period | 28.3749 s |
| Rotation rate | 2.11454 rpm |
| Nominal tangential speed | 44.2869 m/s |
| Nominal Deck B gameplay gravity | 10.0518 m/s² |

A local jump assumes constant gravity across its short flight: h(t)=v₀t−gt²/2, with v₀=sqrt(2g₀×1 m)≈4.42869 m/s, giving a 1 m ideal apex at nominal gravity. The timestep is bounded; repeated input midair does not reset the trajectory. The lower deck has marginally higher modeled acceleration. This is a one-dimensional gameplay approximation, not a complete rotating-body trajectory.

For the trolley, the source reports the centrifugal ratio **gRatio = hypot(x, y−200)/200**. Its crossing of (0, 200, 38) m is on the Z-parallel spin axis; offset along the axis does not itself add centrifugal acceleration. The reported ratio reaches zero there (within floating-point tolerance). It does not include cabin propulsion, bending-track acceleration, Coriolis terms for moving occupants, gravitational gradients, structural stress or biology. Harry W. Jones's [NASA Ames conference paper (2020), ICES-2020-216][nasa-spin] gives the rotation-acceleration relation and discusses artificial-gravity constraints; its space-settlement recommendations are neither adopted nor validated by this game.

![Public gallery viewport of two inhabited station caps connected across the axial tether, with transit overlay and Saturn's rings behind](../gallery/two-caps.webp)

**Existing public single-view observation.** Both cap structures, guide and labels communicate scale. The 1280 × 800 viewport WebP has 39,438 bytes and SHA-256 85daf463e30cf12b10cc180a8df3f5ee552d22137ecfe5e9a90d028b8fccccbf. The receipt records Habitat → Resource Lab, travel phase, one actor, secured rail, shadows Off and orbit time 110.1634 s immediately before capture. Cinematic camera position (344.85875644807413, 162.3156168353766, 37.67029358714307) m, quaternion (−0.10934767708874955, 0.7025475275947132, 0.11678173031853853, 0.6934205682337801), FOV 61.180256877302654° before capture. **The scene advanced during capture:** pre/post centrifugal ratios were 0.87420 and 0.50972; the raster overlay reads 0.6 g. This is a bracketed observation, not an exact frozen pose or a picture of the zero-g midpoint. No conclusion about claw contact follows from this wide still.

The apparent celestial model is independent of spin. [Orbital mechanics](../../src/orbital-mechanics.js) uses kilometres, seconds and radians internally (authored angular elements are in degrees). Saturn's modeled gravitational parameter is 37,931,206.23 km³/s²; the fictional circular orbit is at 155,000 km from center, inclination 18°. Keplerian two-body mean motion n=sqrt(μ/a³) and M=E−e sin E define the elliptical phase; the code solves for E by Newton iteration and rotates position/velocity into the reference basis. The fictional orbital period is 17.29325 h, not the 28.37 s spin period. Eight moons use rounded SAT441/J2000 mean elements; solar direction uses a fixed approximate ellipse. [JPL's mean-elements table][jpl-moons] distinguishes these elements from precise ephemerides, and [JPL's approximate planetary position method][jpl-planets] documents the Kepler solve and orbital-plane transformation.

Orbital time is bounded to 80 simulated days; Reduced Motion freezes applicable visual motion. The chosen pose, simplified two-body model, no live ephemeris or perturbation integration, and art-directed sky rule out real navigation or mission planning. Do not infer celestial distances from room-local metre coordinates or rendered sky mesh scale.

### Preserve authoring source, origins and named motion interfaces

The editable .blend is the source of truth; .glb is the browser transport. The [Khronos glTF 2.0 specification][gltf] defines right-handed metres and +Y up; the [Blender 4.3 glTF manual][blender] documents GLB, coordinate conversion, modifiers, selection and custom properties. The actual expansion-room and board-TV generators use metric units with scale 1; the original scene/crab script uses ordinary geometric dimensions consistent with the metre contract. The crab starts at the floor origin with Blender +Y mapped to runtime −Z. Character forward direction is an authored convention, not glTF's nominal +Z asset-facing direction.

Use named root objects, exact station IDs and floor POI empties; preserve world pose when reparenting mechanical parts. For static expansion geometry, [create_expansion.py](../../scripts/create_expansion.py) applies evaluated modifiers, retains world matrices when detaching parents, applies transforms, groups by material in deterministic order, and keeps the root and POI empties. [export_observatory.py](../../scripts/export_observatory.py) material-batches static geometry; [export_crab.py](../../scripts/export_crab.py) keeps named rigid parts so runtime pivots preserve rest transforms. Joining claw/leg parts by material would destroy that motion interface. [export_distant_furnishings.py](../../scripts/export_distant_furnishings.py) selects original furniture, preserving placements and excluding interactive duplicates.

The scripts use Blender 4.3.2, GLB, applied static modifiers where specified and no exported runtime cameras/lights. Expansion export keeps intended extras, disables animation export and bounds material batches; the board-TV export explicitly requests +Y up and no animations/cameras/lights. The [asset provenance receipt](../asset-provenance.json) records retained lengths, SHA-256 and prior independent cold-export matches. Edit the original .blend under Git LFS, export in an isolated checkout with pinned scripts, verify a second cold export against intended bytes, inspect metadata and compare real anchors/colliders before updating ordinary Git GLBs. This article did not re-export or change assets.

## Evidence and acceptance

The existing original gallery screenshots were produced in a fresh unauthenticated Chromium software-WebGL context, recorded at Worker SHA-256 504d158f086b931fe344ecce5c0da013b71eed0171e7c1ba2daa8c0a210d27a5. The receipt and both retained WebPs entered the public history in [commit 3c9bb51ab2780e6c74f99b0def9ccb7523310dee](https://github.com/futuroptimist/observatory/commit/3c9bb51ab2780e6c74f99b0def9ccb7523310dee), unchanged at this chapter's source. The receipt does not establish the capture's exact source commit; later timing changes are not a new screenshot. **No matched historical baseline is available.** The illustrations are distinct views/settings/times, not before/after evidence. Raw bytes and dimensions were checked against the receipt and the visible original scene content inspected. No new capture or hardware measurement was made. For a future visual improvement, follow the [evidence protocol](evidence-and-review.md), match public revisions' camera/phase/orbit time and renderer conditions, and use a sequence for contact or continuity rather than isolated stills.

Nine focused test files ran 31/31 tests at the pinned public source, with zero failures/skips. The following are rounded actual deterministic measurements, not tolerances inferred from screenshots.

| Reproducible test | Result and relevant acceptance | Scope |
| --- | --- | --- |
| [Physical layout](../../test/station-physical-layout.test.mjs), ten poses/nine edges | Minimum conservative hull-sphere gap 22.397 m (>11 m); pressure sample max gap 0.179989 m (≤0.181 m) | Rigid room/threshold transforms and reverse route |
| Same, centerlines vs unrelated envelopes | Hull lower bound 20.246 m; tube lower bound 0.552 m (both >0.50 m); min dense analytic bend radius 13.065 m (>10.8 m); no terminal re-entry/self-conflicts | Conservative geometric estimates, not stress analysis |
| Same, rendered guide | 1,094 segments; maximum sampled chord error 1.237 mm; collar margin 8.763 mm (>5 mm) | Sampled chord fit, not manufacturing tolerance |
| [Physical cabin](../../test/physical-transit-cabin.test.mjs) | Conservative pod sweep margin 28.007 mm (>20 mm); minimum actual low-g foot clearance 106.882 mm | Authored midpoint pose and geometric bounds |
| [Crab transit](../../test/crab-transit.test.mjs) | Opposed claw clearances 0.0403 and 0.1862 mm (each [0, 0.5) mm), radial opposition dot −0.989 (<−0.95); 301 samples per board/brace/exit phase | Original geometry in isolated fixture, not force balance |
| [Door room clearance](../../test/physical-door-room-clearance.test.mjs) and [physical hatch](../../test/physical-hatch.test.mjs) | 18 actual opaque crossing volumes clear, 18 safe exact arrival approaches, open hinge geometry passes | Actual current meshes and sampled navigation |
| [Passenger sequence](../../test/physical-passenger-sequence.test.mjs) | 18 directed routes, 21 samples/stage; zero unrelated room camera-envelope hits and hatch sight occluders; adjacent phase position differences <3 mm at 0.001 ms seams; arrival error <1 mm; three actual foot surfaces plus fixed handle visible at 0.462 and 1.6 aspect in both tether directions | Actual actor, camera and ray checks, not compositor or physical device proof |
| [Rotation](../../test/rotation-physics.test.mjs), [orbital mechanics](../../test/orbital-mechanics.test.mjs), [LFS boundary](../../test/lfs-source-boundary.test.mjs) | Nominal rotation/jump, two-body conservation and angular-size tests, eight hydrated Blender sources and fourteen ordinary Git GLBs all pass | Model and retained source identity |

Run from a clean public checkout with actual LFS sources hydrated and pinned dependencies:

~~~sh
npm ci
node --test test/station-physical-layout.test.mjs \
  test/physical-hatch.test.mjs test/physical-door-room-clearance.test.mjs \
  test/physical-transit-cabin.test.mjs test/crab-transit.test.mjs \
  test/physical-passenger-sequence.test.mjs test/rotation-physics.test.mjs \
  test/orbital-mechanics.test.mjs test/lfs-source-boundary.test.mjs
npm run qualify:site
npm run test:browser
~~~

Retain the strict [depth audit](../depth-audit.md), which checks actual mesh-triangle candidates, alongside collision, kinematics and actual browser tests. Future doors, guides, rails and poses must preserve finite clearance, exact arrival, actor contact and visible stage progression. Re-run full qualification and the real browser journey; visually inspect a sequence at desktop and responsive portrait aspect, describing any actual touch/gamepad session separately. Changes to the modeling assumptions need their own scope and acceptance; this chapter does not grant implementation authority or establish real-world engineering safety.

## Primary references

- P. E. Hart, N. J. Nilsson and B. Raphael, *A Formal Basis for the Heuristic Determination of Minimum Cost Paths*, IEEE Transactions on Systems Science and Cybernetics 4(2), 100–107 (1968), [DOI 10.1109/TSSC.1968.300136][astar]. Graph search foundation, not this project's geometric clearance proof.
- Harry W. Jones, ICES-2020-216 (2020), [NASA Technical Reports Server record and paper][nasa-spin]. Rotation-acceleration relation and limitations; conceptual research, not certification of the fictional station.
- NASA/JPL Solar System Dynamics, [Planetary Satellite Mean Elements][jpl-moons] (SAT441 reference: R. A. Jacobson, 2022) and [Approximate Positions of the Planets][jpl-planets]. Primary data and methodology, not live ephemerides.
- Blender Foundation, [Blender 4.3 manual, glTF 2.0][blender]. Versioned exporter workflow and asset conventions.
- Khronos Group, [glTF 2.0 specification][gltf], sections 3.4 (coordinate system and units), 3.5.3 (transformations) and 4 (binary GLB). Normative interchange format, not physics certification.

[astar]: https://doi.org/10.1109/TSSC.1968.300136
[nasa-spin]: https://ntrs.nasa.gov/citations/20205005156
[jpl-moons]: https://ssd.jpl.nasa.gov/sats/elem/
[jpl-planets]: https://ssd.jpl.nasa.gov/planets/approx_pos.html
[blender]: https://docs.blender.org/manual/en/4.3/addons/import_export/scene_gltf2.html
[gltf]: https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
