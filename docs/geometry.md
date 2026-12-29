# Two real inhabited caps (v33)

This is a fictional walkable station, not a flight-ready spacecraft design or pressure-vessel certification. v33 replaces the previous illustrative mirrored counterweight with the original ten actual room identities, authored geometry, and all 28 existing discovery IDs; it does not reset discovery or change persistent user settings.

## Canonical graph and frames

`station-cap-topology.js` is the only current portal registry. Its two five-room caps are:

- Near hub: Crew Habitat; spokes Observatory, Engineering, Hydroponics and Commons.
- Far hub: Water and Resource Lab; spokes Atrium Orchard, Fabrication Hall, Science Gallery and Recreation Promenade.
- One unique tether edge between the hubs. Four local routes per cap plus one axial shuttle makes nine undirected edges and eighteen real boarding directions (minimum connected tree for ten vertices).

Every local module is placed once at its actual global pose from `station-physical-layout.js`, with a rigid right/up/forward basis and a tangent floor at the nominal 200m Deck A or 205m Deck B radius. Far floor up vectors point toward the center from the opposite side. The two radial datum points are separated by 400m. The common cabin does not teleport or rotate the room itself: it uses the exact departure and destination pressure threshold, real shared world frame, source-local view transform and destination handoff.

Local route curves have bounded 0.18m centerline sampling, unchanged pressure-radius clearance requirements and straight terminal segments longer than the car. The unique axial route consists of two smooth terminal curves and one straight guide segment (433.533m travel arc including offset and bends; the nominal cap-to-cap radial datum is 400m, not the bent track length). The 400m architecture includes the cap structures and the tether span, not a second 400m pressure tunnel. An independently gimbaled bearing ring follows the actual guide tangent at every sample while the cabin rotates. The 170mm rail has a 180mm inner collar radius, with a measured 1.237mm maximum chord error across 1,094 rendered guide segments (8.76mm remaining radial margin). The guide and terminal pressure sleeves are physical meshes; the sealed car travels outside a pressure tube between the sleeves, with the guide offset alongside the original structural tether.

## Continuous crossing

The existing visible original crab enters the aligned pressure car, grasps the same calibrated rail, shuts both hatches, and remains the only avatar. The sealed tether car keeps its independent attitude while its translation follows the guide; it rotates 180° across the axial center and settles on the opposite floor. The existing world spin axis is Z. The guide's center is [0,200,38]m, so nominal centrifugal acceleration (distance from spin axis / 200m) falls to zero at the midpoint, despite the axial offset. This is a teaching approximation of centrifugal contribution, not a full Coriolis, vehicle acceleration, pressure or biological model. The actual original rig lifts all six feet above its deck while the calibrated opposing claw surfaces stay within 1mm of the fixed rail. Arrival opens the destination hatches and the character walks continuously into the room.

Camera motion remains continuous. The two natural-scale establishing frames look at the actual station midpoint with all ten real room centers within the desktop and portrait frusta; a closer intermediate frame exposes the restrained foot lift. The same physical sky is rendered (no guaranteed Saturn framing if real sky position is elsewhere). Settings Travel and Reduced Motion keep their previous immediate-travel and skip behavior.

## Physical validation

Current actual 18 directed routes, both cap profiles, every room's actual source-derived geometry, seasonal decorations, TV hinge stages, original crab and all transfer stages retain the strict actual mesh-triangle depth gate from v32. Extra tether-only travel phases sample close, wide and intermediate frames. No depth bias or material-based waiver is used; historical mirrored/30-edge visual-only code exists exclusively as explicitly test-only historical fixtures, retaining its original tests, not as served runtime.

The authored room pressure apertures were regenerated from Blender 4.3.2. The public asset provenance records the reviewed editable sources and deterministic GLB exports. The Habitat sofa and its conservative navigation footprint move clear of the Commons aperture, and the Promenade return ends outside the destination portal reach, avoiding accidental loop re-entry.

## Distant real furnishings

The active room and actual destination use the full interactive original model. The other real shell groups own source-derived distant furnishings in their unchanged room-local positions. Six original editable Blender models export material-batched actual furniture-only GLBs with deterministic cold receipts; four procedural interiors use the same existing authored furniture primitives without their structural floor/walls/canvas labels. The remote models exclude dynamic crab, project board screen, seasonal/interactive objects and duplicate deck/walls. They are not rendered while their parent shell is omitted for the active room or destination.

Each room contains a core of original recognizable geometry and a detail layer governed by its projected screen size, with hysteresis (desktop 3/2px, compact 3.5/2.2px). Both sides use the same world-space point of view and synchronized physical Sun/Saturn illumination. Remote surfaces receive the existing raster lighting; distant meshes do not create extra shadow maps or cast outside the active shadow frustum. The full active room retains its original per-frame shadow behavior. Six exact authored source/GLB selection receipts are in `assets/distant/` and are not served to browsers.

Strict source qualification now includes both actual desktop and compact caps/tubes in both complete-detail and core-only furniture states, all ten shell ownership pairs, and original dynamic avatar/cabin/room transfer geometry against the full remote furniture superset. Extra metadata does not substitute for actual visual browser review.
