# EVA boost steering regression (open)

## Symptom and scope

Reported on 2026-12-31 at approximately 03:34 UTC: with an experimental
EVA suit enabled, holding the boost control or Space did not produce the
expected controllable movement in a hydroponics room. This is an interaction
regression, not an identified outage of the public standalone demo. The first
affected build, onset time, exact actor coordinate, and extent of affected
sessions have not been established.

## Root cause

A source-level investigation confirmed two independent movement defects:
lateral movement was suppressed for the entire powered lift and descent,
including valid clear floor; and a blocked lift sampled its local clearance
only when the hold began. Walking into a clear location while continuing
the same hold did not reassess lift availability. A composed hydroponics
geometry fixture reproduced the latter behavior, but the exact trigger
and actor position in the reported interactive session were not observed.
No claim is made that the keyboard or pointer itself was defective.

## Proposed fix

Keep thrust and directional movement independent. Allow ordinary legal floor
movement out of blocked lift locations, reassess clearance while a hold
continues, and check each prospective airborne step against the full suited
footprint, existing obstacle/portal constraints and local overhead limit.
Reject unsafe steps rather than bypassing the collider or snapping through
a lower ceiling. Preserve controlled descent, hold release/cancellation,
ordinary jumping, and established travel behavior. Show a local blocked
boost indication instead of leaving the control apparently ineffective.

## Verification and outstanding gate

Focused deterministic source and actual authored geometry fixtures reproduced
both mechanisms and exercised the proposed correction: lift recovers during
the same held input, horizontal steering continues in clear space, planter
and lower-ceiling constraints reject unsafe movement, and release descends
to the floor. The exact local candidate passed 255 ordinary tests, all
1,585 strict geometry/depth cases with zero exposed or unresolved candidates,
and 95 exact built Worker routes. The existing sampled overhead contract is
not a continuous swept-volume proof for arbitrary thin fittings. These
source and build receipts do not establish real desktop, touch or controller
acceptance. The normal managed interactive preview timed out before the
scene was ready, so no corrected live behavior or recovery is claimed.
The public standalone source does not contain the experimental EVA feature;
no public runtime fix is being represented by this record.

Status: **open**, locally qualified, pending actual interactive acceptance
before publication or recovery can be recorded. The public
[physical modeling and interaction contract](../docs/techniques/physical-modeling-interactions.md)
and [evidence requirements](../docs/techniques/evidence-and-review.md)
provide the applicable engineering standard, not independent evidence of
this reported session.
