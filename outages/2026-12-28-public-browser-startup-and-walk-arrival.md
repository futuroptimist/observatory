# Initial public browser startup and walking arrival

## Symptom

On December 28 (UTC), the initial public source PR's first hosted browser smoke
failed at the smartphone Chat button. The actual Playwright log reported a
30-second click timeout after the button was found visible, enabled, stable and
scrolled into view. No page errors or unexpected network requests were reported.
The preceding dependency, strict geometry, build, and Chromium installation
steps passed. A separate code review found a real auto-walk arrival defect.

## Root cause

The cause of the hosted first-input timeout was not established. Software WebGL
rendering or automation latency was plausible, but the log did not prove it.
Separately, the actual Habitat-to-tether route from local (1.8, -3.7) exhausted two
replans at 8 ms and 16 ms frame intervals because the final waypoint was removed
within 2.5 cm before the actual interaction approach predicate was true. No
causal link between this navigation defect and the earlier startup timeout was
established.

## Fix

The candidate retains the final waypoint until actual valid arrival; invalid
zero-distance waypoints replan safely. Tests exercise actual arrival at six
frame intervals (8–75 ms). The hosted non-capture smoke uses the existing
shadows-off graphics preference in a fresh browser, asserts the actual effective
preference, hit-tests the smartphone control and keeps its real non-forced
click, route, offline and network assertions. No application graphics default was
changed.

## Verification

The corrected hosted run passed 185 tests, 602 strict geometry/depth cases with
zero candidate, exposed or unresolved overlap pairs, 71 Worker routes, and all
seven actual travel arrivals. The browser requested 66 allowed local paths and
passed. A separate fresh actual local startup at default medium graphics
rendered with shadows enabled, verified the smartphone hit target and completed
the real click. Fresh review was clean. The public source PR is not merged;
see the separate LFS migration record.

- [Initial hosted failure](https://github.com/futuroptimist/observatory/actions/runs/52236724017)
- [Corrected hosted pass](https://github.com/futuroptimist/observatory/actions/runs/52238831525)
- [Public source PR](https://github.com/futuroptimist/observatory/pull/1)
