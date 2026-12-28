# How the lounge is lit

[Open the lounge](https://klaus.co.nz/apps/tv-room-simulator/?layout=original&view=interior) and press **G**. Look at the shaded wall above the green sofa, then the lit patches on the upholstery. The switch removes the reflected diffuse contribution at fixed exposure. Sunlight, sky, lamps and surface reflections have their own controls or passes.

## Check a placement

1. Set the plan orientation, city, date, window positions and coverings in **Sun**. Select a seat and check where the openings appear relative to the screen. Repeat for the end seats.
2. Open the walkthrough and choose **Light & detail → Local sun path**. Slide the time between morning and evening. **Late sun** is a fixed illustration with a soft tree shadow. Only the local path uses the configured sun direction.
3. [Start with the screen dark](https://klaus.co.nz/apps/tv-room-simulator/?layout=original&view=television&picture=off). Move sideways. The reflected windows should move across the screen. Change **Shades** between fully open, half open and closed. Return to **As arranged** to use the individual openings from the plan.
4. Switch **TV picture** on and compare from the same seat. Use the planner for numerical distances, sightlines and reflection warnings. Use a tape measure before choosing a stand.

The camera preview is a design aid. It cannot measure a panel’s luminance, reproduce a particular coating or certify a glare-free installation. Local time changes the sun direction. Cloud cover, the actual neighbouring buildings and the exact trees outside remain unknown. The garden is illustrative and stays out of the solar calculations.

## Comparing a lit room with a dark one

Open [Movie night at 14:13](https://klaus.co.nz/apps/tv-room-simulator/?layout=night&view=sun&camera=seat&clock=14:13). Close the blinds, drag down to see the downlights and use **Room lights**. Compare the lens, the patch around the wall fitting and the carpet. Open the blinds and repeat. The switch controls the visible emitters, direct pools and warm bounce. A brighter sky can make a lamp look less prominent while its output stays fixed.

**TV brightness** scales linear picture colour before reflections are added. The preview uses a square curve with unity gain at 65%. At 0% the glass can still reflect the room. A 16 × 9 sample estimates the average colour for a soft area light facing into the room. Moving footage is sampled locally up to eight times a second. This approximation accounts for screen area, angle and distance. It omits detailed occlusion of the TV light and doesn't change any manufacturer's measurements or the solar ray tests.

## Aiming a wall-mounted screen

Select a seat, switch to **Wall mount** and try **Aim TV → Face seat**. The model pivots around the centre of the picture. It holds the centre height fixed and extends the arm as needed to keep the nearest corner clear of the wall. A wider TV can need more reach at the same angle. The [mount model](../src/mount.js) uses an illustrative 80 mm case and backplate, 2 mm of wall clearance, up to 45° of swivel either way and up to 15° of tilt. The flat screen face starts 82 mm from the wall. Check the actual bracket dimensions, cable space and the TV manufacturer's installation instructions.

The TV mesh, viewing measurements and sunlight checks use the same [screen plane](../src/study.mjs). Every viewing sample follows the tilted face. The aiming readout measures the full angle between its normal and the line to the viewer. The main off-axis reading measures only the horizontal component. Head turn depends on how the seat faces, and the angle of looking up or down depends on eye height and screen position. A tilt alone cannot fix a TV installed too high.

## What the references taught us

- [Green Chair Apartment](https://green-chair-apartment.williamzxng.chatgpt.site/) pairs detailed geometry with distinct treatments for different surfaces. Its delivered client has separate geometry, surface and lighting data packs, material-specific shaders, shadow sampling and a reflected camera. Look at how fabric meets the floor and how a window lights the recess around it. Those transitions are useful quality checks even with the furniture removed.
- [Thomas Ricouard’s Afterlight write-up](https://developers.openai.com/blog/building-afterlight-with-astra) separates baked sunlight from a movable light source. Its most useful comparisons hold the camera and exposure fixed, isolate bounced light and examine small movements where visibility can switch abruptly. Here the sun, blinds and large objects can all move. The simulator recomputes a lower-resolution light field as the plan changes.
- [Project Backdoor](https://project-backdoor.dimillian.chatgpt.site/) is a separate example. Its browser code uses WebGPU shading for lightmaps, bounce and reflections. The dark interior is a useful check for preserving detail near both a bright screen and a shaded wall.

These observations come from the public clients and the linked article. They do not establish how the creators authored or baked the original assets. The implementation here uses Three.js and WebGL 2. The outdoor panorama and lighting source are from [Garden Nook](https://polyhaven.com/a/garden_nook). See [asset credits](../public/third-party.txt).

## How an edit reaches the image

| Change | Work performed | Approximation |
| --- | --- | --- |
| Move a blind or slide a curtain | [Drapery](../src/drapery.js) changes with the opening. [Lighting](../src/radiance.js) gates direct sun at the open part of a pane and updates the shadow map and sky contribution. | Cloth has a soft glow. Its covered portion blocks direct sun in the model. |
| Move the sun or large furniture | A [worker](../src/transport-worker.js) traces paths through a [simplified room](../src/transport.js) for up to two diffuse bounces. A 13 × 8 × 14 grid carries light colour, direction and sky visibility. | Large shapes use boxes. Fine contact comes from the geometry and screen-space occlusion. The field can take a moment to catch up during a drag. |
| Move your head | The shader interpolates the cached grid. [Reflected cameras](../src/looking-glass.js) capture the mirror, monitor and TV from the current eye position using the surface as the near plane. | Reflection blur approximates coating roughness. Reflections do not recurse. The pressed glass blocks have a separate model for the adjoining hall. |
| Move close to furniture | [Upholstery](../src/upholstery.js), [rugs](../src/floorcraft.js) and [cabinetry](../src/console.js) use geometry for relief, piping, fringe and joinery. Textile normals and wood grain add detail at a smaller scale. | Cushion shapes, seam placement, hardware, tabletop objects and garden planting are visual interpretations. |
| Change resolution | [The render passes](../src/ambient.js) combine high dynamic range lighting, occlusion, atmospheric light and a film response. **Light & detail** shows the actual rendered dimensions. | Native targets up to 8,294,400 scene pixels. Secondary passes have independent budgets. Touch and lower-capability devices reduce work. |

## Repeatable checks

Run the usual `npm ci`, `npm test` and `npm run build` first. For the optional GPU review, install Playwright without changing the app dependencies.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node scripts/interaction-review.cjs
node scripts/render-review.cjs
```

The [interaction review](../scripts/interaction-review.cjs) starts a fresh browser profile and the default sample lounge. It checks that camera drags starting on the bookcase and sofa leave the layout alone. It also checks selection, cancellation while the mouse is held, rotation, undo and redo, independent TV slide and height adjustments, and saving and reloading a room in feet and inches. The pick coordinates depend on the starting camera and sample layout.

Set `CHROME_BIN` to test an existing Chrome installation. The [review script](../scripts/render-review.cjs) starts a loopback-only Vite instance with a temporary camera hook. It uses the furnished sample. The built app contains no test hook.

At eight eye positions it moves both eye and target 10 micrometres sideways and back. At 1250 × 800 it compares mean absolute RGB difference on a 0–255 scale and counts pixels changing by over 24. A mean change of 1 or more, or a change in at least 1% of the image over that threshold, calls for inspection. It also switches bounce off and back on and checks the WebGL drawing buffer at 3840 × 2160. Inspect `test-results/comparison.json` and `test-results/lounge-4k.jpg`. Fine edges can shift by a pixel. A wall changing brightness or a reflection disappearing needs investigation even if the mean is low.

For a human review, compare the same seat with the picture on and off, the drapes at both limits and halfway, and lamps on after dark. Walk past the mirror in both directions. Finally change the room dimensions and move a sofa to check that lighting still follows the plan. These tests measure stability and response. They cannot prove photographic fidelity.
