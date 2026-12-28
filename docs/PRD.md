# Plan a lounge before you buy
Product requirements and critique · 28 December 2026 · TV Room Simulator

## The decision
Someone with a tape measure and a phone should be able to compare two credible ways to furnish their own lounge. They should leave with dimensions to take shopping, a placement to try, the seats that still have problems, and the things to check in person. Moving a sofa or shading a single window may be a better purchase decision than paying for a bigger television.

## Three starting points
- Moving or renting. Recreate the room, mark a socket and openings, keep a freestanding option, and see if a second-hand sofa fits. Keep the landlord’s walls intact.
- Replacing a TV. Keep the seating fixed. Compare apparent size, side seats, reflections, console and wall fit, and any difference in price using real quotes.
- Hosting a group. Choose furniture and populate seats. Keep the weakest view visible. See how moving one chair affects everyone else, including the person behind it.

## The shortest useful journey
1. Choose “Plan my room” or explore the furnished example. Show measurements and which way is up on one live sketch. Ask for only width, depth and ceiling to start. Accept later correction.
2. Add windows, doors, a power point and location as needed. Show which corner each measurement starts from. Accept a city without an address. Orientation means looking outward through the top wall. Make the assumed heading explicit.
3. Place a sofa the buyer can actually get. Allow external width, depth, back height, cushion height, number of places and measured eye level. Then add a chair, another sofa or a person. Keep dimensions when testing a different screen.
4. Compare walls. Let a renter exclude mounts and a buyer keep the sofa where it is. Explain rejected options. Never hide furniture or silently switch screen size to improve the result. Show the off-centre seat and the uncovered doorway before offering a move.
5. Test the shortlist. Sit in each seat, drag through daylight on the intended date, close one blind and repeat. Compare size separately from image technology. Show how finishes affect room sound. Offer an undoable move.
6. Leave with a shopping note. Include panel width, leg spread, base depth, stand height or mounting centre, estimated power route, sofa position, number of clear views, exposure and the unresolved checks. Save or copy without signing in.

## Requirements for the first useful release
- Room. A rectangular room works on a phone. Invalid dimensions, overlaps between openings and out-of-bounds glazing have actionable feedback. The example and user room have separate local drafts. Export geometry separately from furniture arrangements.
- Furniture. Users can add a 1, 2 or 3 place item, edit dimensions and place a viewer. Detect footprint conflicts for suggestions. Respect existing furniture. Preserve a manual alternative when nothing fits.
- Placement. Compare feasible positions on each wall for the chosen size. Distinguish planning preferences from physical limits. Report clear seats separately from those meeting the angle targets. Give actual metres and degrees alongside any colour. Never promise an optimum from a finite search.
- Fit. Use manufacturer case dimensions, stand spread, foot depth and lift where available. Explain the difference between cabinet surface height, screen centre and bracket position. Point to the model sheet for weight and mounting. A user-selected mount does not establish a wall’s suitability.
- Daylight. Show a draggable sunrise-to-sunset arc, time and date in local civil time and a compass that follows the camera. Let people raise each blind or part each curtain by a measured amount. Update the room shadows, screen reflection, direct illumination and possible sun glint together. Explain sampling and the absence of weather and external obstructions.
- Price. Allow same-size and different-size comparisons. Show model, region, source, date and editable prices. Avoid any default premium or composite purchase score. Show missing measurements as unknown. Never equate measured peak luminance with perceived brightness.
- Sound. Distinguish arrival timing for a particular listener from estimated decay across a room. Make absorbent coverage and finishes editable. Report a baseline and change at a stated frequency. Do not promise an audible match.
- Trust. Keep coordinates and personal assets outside shared links. Support touch, keyboard, visible focus, local save, reset and undo. Text must explain each warning without requiring a colour key.

## Critical review of this brief
- “Everyone” risks an interface built for specialists. The first screen needs a fast room entry, an example and a single decision to try. Keep technical assumptions behind details. Defaulting to the example should never imply the visitor has entered measurements.
- A single good-seat count hides blocked faces and trade-offs. Show the count of clear seats, the worst obstruction, the selected viewer’s angle and any borderline measurements. Prefer a feasible alternative with explicit downsides over a universal score.
- The largest source of error is often the input. A reversed compass, estimated eye level, missing overhang or open-plan kitchen can dominate a precise calculation. Before buying, remeasure and mark the panel and furniture on the floor or wall with tape.
- “Photorealistic” can imply precision the model lacks. Evaluate carpet scale, upholstery, daylight, grounding and shadows with side-by-side room views. Keep interactive geometry even when decorative detail is simplified.
- A deal on a used sofa changes the constraints. Future work should support independent product candidates, budget totals, room-entry clearances, multiple sockets and a locked item list. A cable route is a planning estimate. It does not resolve crossings, installation or safety.
- A rectangular plan cannot represent every home. Recesses, angled walls, bay windows, model-specific bracket reach and stops, swinging doors, radiators, uneven sunlight, speakers’ directivity and measured bass response need distinct models. Treat these as gaps until verified.

## Release checks
- Reproduce a small rental from measurements on a phone, reject a window that crosses a corner, resize and add a second seat without losing the draft. Confirm the original example still opens.
- With a fixed TV and eight people, compare the arc before and after moving the eighth person. Preserve eye measurements, orientation and panel choice. Test a ninth person. Reject a fit that creates overlaps.
- Compare a clear morning and evening in Auckland, switch hemispheres and rotate the plan. When facing the example room’s heat pump, the compass should read north. Test partly drawn curtains on both sides, a split pair and a blind at half height. Only uncovered glass should contribute direct and reflected daylight. Close everything and verify both paths vanish. Time calculations must survive a daylight saving transition.
- Compare a hard floor with a padded carpet while holding the geometry fixed. Speaker distance should stay fixed while the estimated decay changes.
- Verify a public build contains only example assets. Check phone and desktop in Chromium and WebKit. Confirm that the shopping note identifies assumptions and omits private coordinates.

## How to know it works
Run a moderated test with at least five people across the three starting points. Ask them to make a decision from measurements and a real furniture listing without a tutorial. Target four out of five completing two alternatives in ten minutes, finding the worst seat, explaining the glare estimate, and naming the right stand height. Record misclicks and misunderstood terms. These are targets for a future user study. Automated checks and expert walkthroughs cannot establish them.
