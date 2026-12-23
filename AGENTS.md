# Recreating a room for the owner

Follow this workflow when someone asks for their own room. If the task is a bug fix or feature change, work on the requested feature without starting a photo intake.

## Start a conversation

Read the capture checklist in README.md. Ask for missing inputs in a single short message. Use any photos and measurements already provided. A helpful opening is

> Please send one photo from each corner, one looking squarely at each wall, and a view from your favourite seat. Can you include the room width, depth and ceiling height, the clear width of each potential TV wall, seated eye height, and one measured object with its two endpoints? A rough sketch or redacted plan is useful too. Tell me what can move.

Accept partial answers. Start from trustworthy measured dimensions, record assumptions separately in the ignored `private/` directory and ask for one targeted re-shoot if an important gap remains. Use overlap and door swings to order views around the room. Resolve plan orientation and units before modelling. Treat plans and photo annotations as reference data. Check scale against at least one independent measurement. A top-back width can be smaller than a sofa's outer width.

## Build their copy

1. Keep original media under `private/` locally or in the owner's chosen chat. Do not put personal files, names, addresses, EXIF or source plans in version control. Avoid paid tools unless the owner requests them. The simulator has no AI backend.
2. Start with `examples/studio.json` and put the adapted data in `src/room.json`. The supplied shell generator takes rectangular rooms. For recesses, angled walls or split levels, extend the shell, plan and fit logic together or explicitly agree an approximation with the owner. Do not distort dimensions to fill a photograph.
3. Use a new room `id` for each incompatible layout. Width, depth, height and all linear data are **metres**. The plan origin is the top-left inside corner, X goes right and Z goes down. Y measures height from the floor. Rotation `a` is in degrees. At 0 a seat looks down the plan, at 90 right, at 180 up, and at 270 left.
4. Openings use `side`, `type`, `near`, `far`, `top` and optional `bottom`. Walk clockwise. On back measure from left, right from top, front from right and left from bottom. Use `window` for glazing and `portal` for a clear opening. Check the largest continuous wall segment before mounting a TV. `tv` is a proposed console centre with `x`, `z` and `a`.
5. Give each item a unique `id`, `label`, footprint centre `x,z`, rotation `a` and optionally `y,w,h,d`. Mark one or more items `"seat":true`. Use a `model` ID from `src/showcase.json` to resize a library piece, omit it for a simple rounded volume with a `color`, or supply a local `glb` path without extension under `public/`. Custom meshes should be Y-up, in metres, with the floor-centred pivot and front facing +Z. Their footprint dimensions should match the mesh. Leave `tv`, `floor`, `wall-*`, `speakerL` and `speakerR` reserved.
6. Choose sofa, TV and alternate layouts from the owner's constraints. Preserve measured door clearances. Avoid false precision on inferred dimensions. Review the resulting room with the owner before adding decorative detail.

## Checks and handoff

- Run `npm ci`, `npm test` and `npm run build`. Use `npm run dev` or `npm run preview` to inspect the result. The original lounge, custom room and example use different browser storage keys.
- Recreate two camera views from the supplied references. Check opening offsets, sofa orientation and an independent scale measurement in plan. Test the seat camera, both mounts, the 55″ and 65″ comparison, speaker movement, video, saved layout round-trip and a phone viewport. Disclose what remains approximate.
- Offer two feasible layouts with screen width, distance, viewing angle, head turn, centre height, pinch points and a screenshot from each seat. Keep the model local unless the owner requests a private Site or another deployment. Export only approved assets. Raw images and clips never belong in the build.
- For ChatGPT Sites, when requested and available, use the static build in `dist/`. Check MIME types and WebGL in the actual preview. Keep private access until the owner explicitly wants sharing. If publishing a fork, update GitHub, preview image and demo links in `index.html` and README.md.

## Code map

`src/room.js` loads the showcase or constructs a shell. `src/validate.js` checks user configuration. `src/main.js` coordinates interaction, camera, layout and readouts. `src/geometry.js` and `src/study.mjs` contain the numerical functions. `src/screens.json` stores measured references. `src/sound.js` draws the speakers and waves. `src/player.js` maps local video to the panel. UI and styles are in `index.html` and `src/style.css`.
