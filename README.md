# Kepler’s Orbital Observatory

A walkable orbital habitat built from original Blender models and Three.js. Explore ten rooms arranged in two five-room caps, ride the guided tether shuttle and discover 28 stations as Kepler the crab. The physical model is educational and fictional, not a spacecraft engineering design.

## Explore the station

![The illuminated orbital observatory, telescope, lab desks and Kepler the crab, framed by Saturn and its rings](docs/gallery/observatory.webp)

*The original observation deck with Saturn filling the panoramic windows.*

| Through the skylight | Crew habitat |
| --- | --- |
| ![Saturn’s rings and the distant orbital modules seen through the round skylight](docs/gallery/skylight.webp) | ![Crew bunks, hydroponic plants and Saturn beyond the habitat](docs/gallery/crew-habitat.webp) |
| **Two-cap tether** | **Water and resource lab** |
| ![Both station caps visibly connected by the guided tether during transit](docs/gallery/two-caps.webp) | ![Crab beside three cylindrical tanks at the water filtration array](docs/gallery/resource-lab.webp) |
| **Atrium orchard** | **Fabrication hall** |
| ![Crab approaching the canopy orchard's two leafy fruit trees](docs/gallery/orchard.webp) | ![Crab beside the fabrication hall's repair gantry and tool fixtures](docs/gallery/fabrication.webp) |

All seven images are real frames from the standalone browser build, not concept renderings. [Capture provenance](docs/gallery/receipt.json) records the camera, frame and source build. The tether screenshot includes the actual in-game cinematic overlay.

## Run locally

Install a current supported Node.js version, then:

```sh
npm ci
npm run build
npm run dev
```

Open the loopback URL printed by the local server. No accounts, credentials, external messaging, or live project data are required. The Promenade screen displays fictional sample tasks; the communications console is disabled.

## Controls

WASD moves, arrows or drag look, F interacts, Space jumps, L opens the skylight, and Escape skips transit or dismisses the current dialog. Touch and standard-mapped gamepad controls are also available. Settings contains look inversion, reduced-motion-compatible travel controls and graphics quality.

## Architecture

Editable Blender assets are the source of truth; GLB assets are deterministic browser runtime geometry. The station’s authoritative graph has eight local pressure routes and one unique guided tether shuttle crossing the spin axis. [Geometry design](docs/geometry.md) describes the actual scene and [depth-audit guide](docs/depth-audit.md) explains the strict regression checks. [Public demo boundaries](docs/public-demo.md) describe the inert synthetic integrations. The [techniques handbook](docs/techniques/README.md) explains how to document, reproduce and review engineering techniques.

## Qualification and license

Run `npm run qualify:site` for the complete test, actual depth/camera audit and build/route gate. For a fresh browser smoke and optional new gallery captures, install the pinned Chromium with `npx playwright install chromium`, then run `npm run test:browser` (or `npm run test:browser -- --capture .build/gallery`). Three.js and stats.js are pinned and MIT licensed. See [LICENSE](LICENSE) for this repository. No private deployment or original private Site history is included.
