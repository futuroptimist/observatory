# Actual-mesh depth audit before source release

The screenshots are not a reliable guarantee against visible z-fighting. Use
the rendered source geometry and camera transforms, not object names, material
colors, collision proxies, or fixture screenshots as an exemption.

- `npm test` includes the positive duplicate-plane control, genuinely
  separated seam, exact one-sided opposition, mirrored instances, explicit
  no-depth-write alpha layers, and the actual Habitat → Resource Lab regression
  with the uncut original room GLBs, real pod and real 27 travel-camera poses.
  The repaired room must have neither an unresolved same-facing pod/floor
  pair nor any sampled visible floor competition. The physical 3mm gasket separation clears the conservative 32m bound too.
- `npm run audit:depth -- --output depth-audit-report.json` is the
  comprehensive additional prepublication gate. It exits nonzero if any
  unresolved geometric candidate remains. Review and physically repair the
  reported components; do not mark the gate passed based on a quiet screenshot.
  `--report-only` is explicitly diagnostic: it may return a file while findings
  remain, and prints FINDINGS_OPEN (never PASS for nonempty findings).

The shared actual runtime constructors and GLB bytes supply all ten interiors,
all 30 directed routes at nine stages and three samples (start, midpoint, end),
both desktop/compact exterior caps/tubes/supports/tether profiles, both seasonal
packs, four nontrivial phases of every station hatch, nine board-TV phases,
representative crab rigid articulation including blink/phone, actual pad,
guide, soft shadow and skylight meshes. Exterior camera qualification samples
20 actual bounded lens/aim/aspect skylight poses and 150 real transfer camera
poses per profile, respecting omitted active room shells and sampled occluders.
Room camera rays sample the canonical in-game view at each station/portal/spawn
in four headings. All use transformed metres, indexed/non-indexed geometry,
instanced transforms, visibility, draw ranges and material sidedness.
The scene uses rigid transforms; the depth audit normalizes mirrored winding.

Geometry broadphase uses world-space bounds and triangle sweeps. Near-parallel
surfaces must have a positive clipped projected polygon (minimum 0.1 mm²)
within the actual separation band. The strict floor is 0.25 mm; travel cases
also use a conservative two-depth-quantum 24-bit perspective bound out to
32 m using the actual camera projection. Report each component name, triangle
indices, maximum sampled overlap, aggregate area, coordinates, separation,
orientation and visible sample camera label. Significant same-facing surfaces
cannot be cleared by having the same material or sharing a mesh.

Separate geometric proof classes retain exact opposing closed solid boundaries,
strictly enclosed convex opaque occlusion, exact antiparallel front-side-only
culling, and submicrometre (less than 0.5 µm projected width and 1 µm plane gap)
numeric edge contacts. They are not name-based exceptions. Two explicitly
non-depth-writing surfaces are separately inventoried as alpha-order layers;
one transparent layer coincident with a depth writer remains a finding. No
camera observation does not imply geometric clearance: unresolved findings
remain in the full report.

Limits: this is a bounded deterministic triangle/camera sweep, not an exhaustive
continuous-time or arbitrary-view proof, physical GPU timing, or pixel-level
shader/texture/transparent sorting/shadow-grid validation. Separate sky-pass
geometry, line/point holograms, shader-dependent displacement (which fails
closed if encountered as an unaudited mesh), dynamic shadow maps and canvas
texture pixels require independent real-browser rendering checks. Camera
exposure samples prove that a representative point can compete in the actual
depth buffer; they do not prove every point visible or every unsampled point
hidden. Preserve both the strict geometric report and real-browser route proof.
