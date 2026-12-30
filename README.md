# TV Room Simulator

**Which wall, which sofa and how big a TV?** Plan your lounge, compare screens at the same seat, and see who loses the view when friends come over.

[Try the 3D room](https://tv-room-simulator.hackhumanity.workers.dev/) · [Compare from the sofa](https://tv-room-simulator.hackhumanity.workers.dev/?layout=lounge&view=compare&size=65) · [Move the speakers](https://tv-room-simulator.hackhumanity.workers.dev/?layout=lounge&view=sound) · [Make it your room](#make-it-your-room)

[![Where should the TV go? A screen on a wood console and two sofas in the sunlit lounge](public/preview.jpg)](https://klaus.co.nz/apps/tv-room-simulator/?layout=lounge&view=interior)

[Try a rolling TV stand](https://klaus.co.nz/apps/tv-room-simulator/?layout=pair&support=cart&advance=30&view=seat&viewer=2). Choose **TV → Wheels** to move the screen forward or back in short steps and adjust the centre height. Switch to **Views** to see how the move affects other seats. The example uses the footprint of the [FITUEYES Eiffel V2 FT88](https://fitueyes.com/products/eiffel-v2-ft88-tv-stand?variant=41140399013949). The frame, shelves and panel offsets are illustrative. Check the actual height, load rating, mounting holes, brakes and tip protection with your TV fitted.

Choose **Plan my room** on the TV tab to enter your measurements, or start with the furnished example. The planner runs in your browser. It has no account system or upload endpoint.

[Walk inside the lounge](https://klaus.co.nz/apps/tv-room-simulator/?layout=original&view=interior) · [Check a dark TV for reflections](https://klaus.co.nz/apps/tv-room-simulator/?layout=original&view=television&picture=off) · [Lighting and render checks](docs/RENDERING.md)

In the walkthrough, open **Light & detail**. The opening view uses illustrative late sunlight. Choose **Local sun path** to try your room's date, direction and time. Change **Shades** to see what closing them halfway does. Press **G** to compare reflected light at the same eye position. Use the **Sun** tab to set the location and adjust individual coverings.

## One TV, several ways to use the room

The furnished example has 12 arrangements grouped in the layout menu. Try [reading by the windows](https://klaus.co.nz/apps/tv-room-simulator/?layout=daytime&view=room), [the main sofa](https://klaus.co.nz/apps/tv-room-simulator/?layout=pair&view=sun&camera=seat&viewer=2), [a film for eight](https://klaus.co.nz/apps/tv-room-simulator/?layout=eight&view=sightlines&camera=3d) or [a circle of twelve](https://klaus.co.nz/apps/tv-room-simulator/?layout=circle12&view=room). The screen stays on one wall. Pick 55″ or 65″ and switch occasions to compare at the same size. Save your own arrangement before trying a preset.

The movie layouts include sample heights, low cushions, closed shades and a dark room. In **Views**, switch seats, check the lower edge for obstructions and try changing people's heights. For coffee, reading, conversation or the yoga mat, the screen starts off. Use **Room** to add chairs, cushions, footrests and mats or adjust their dimensions. Only seats can have viewers.

## Measurements

The toolbar starts in **Metric** (metres and centimetres). Choose **Feet & inches** there or in **Plan my room** to switch the whole planner, including seat checks, power distances and shopping notes. On phones, look for **m/cm** or **ft/in**. The choice stays in this browser for all rooms on this site.

Enter room dimensions and openings in metres or the two feet and inches boxes. A 12 ft 6 in wall is 3.81 m. TV diagonals always use inches. VESA mounting patterns stay in millimetres so they match bracket markings. Switching units leaves saved layouts, JSON measurements and viewing angles unchanged.

## Compare two arrangements

1. Enter width, depth and ceiling height. Add windows and doors on the live plan. Each row names the corner to measure from. In **Room**, match your furniture or add a piece you are thinking of buying. Put people in their usual seats.
2. [Compare walls](https://klaus.co.nz/apps/tv-room-simulator/?view=options) on a stand or wall mount. Keep seats fixed or let the selected sofa move. The search tries five positions on the longest unbroken run of each wall and up to four alternative centred sofa distances. It checks furniture footprints and a 60 cm strip at doors. It ranks clear views first, then viewing targets, obstruction, reflections and focus seat angles. The shortlist can miss other valid placements. Add a power point to see a straight-line floor distance. Save the shopping note before you visit a shop.
3. In [Sun](https://klaus.co.nz/apps/tv-room-simulator/?layout=clear&view=sun), set the city, date and direction you face looking out through the top wall of your plan. Scrub the sky or play the day. Try lowering a blind just enough to keep sunlight off the TV, then check the reflection from a different seat.
4. [Compare TVs](https://klaus.co.nz/apps/tv-room-simulator/?view=picker) and pin A before moving anything for B. The [NZ listings](src/models.js) include dated prices, model dimensions, stand and lab references. Enter your quotes. Compare width first, then test different panel technologies at the same size.
5. In **Sound**, compare floor finishes, rug coverage, upholstery and curtains. The [Sabine estimate](https://www.montana.edu/rmaher/eele217_sp13/reverberation_time.pdf#page=3) uses approximate mid-frequency coefficients and a seat footprint proxy. Small or connected rooms and bass behaviour need real measurements.

See the [requirements and critique](docs/PRD.md) and [adversarial review](docs/REVIEW.md).

### Mark out a TV on your wall

[Measure the 65″ LG C6](https://klaus.co.nz/apps/tv-room-simulator/?layout=pair&size=65&view=measure) or pick any size and model in **TV**. Width and height include the frame and exclude the stand. Choose **Measure** to see where to tape the bottom, centre and top for your console, wheeled stand or wall mount. **Check a space** compares the available width and height against the TV, optionally including its own stand. Leave room for cables and ventilation as specified by the manufacturer.

### Compare reflections from your seat

Choose **65″ → Samsung S90H · Glare Free**. In **Sun**, compare the matte Samsung and glossy LG C6 on the same TV. Move the divider, change seats and try the blinds open and closed. **Compare TVs** also shows the same frame side by side. Applying a TV keeps the blind settings you tried. Undo restores the previous model and shades.

For a repeatable example, add `?layout=pair&model=QA65S90HASXNZ&view=sun&camera=seat&clock=13:30&shades=100&compare=wipe` to the app URL. Use `compare=tv` to open both previews. Both links load a sample layout, so save a custom layout first.

The [Samsung NZ specification](https://www.samsung.com/nz/tvs/oled-tv/s90h-65-inch-4k-smart-tv-qa65s90hasxnz/) gives the case and stand dimensions. The mounting pattern is 300 × 200 mm. Enter the actual lower hole height in **Measure** for bracket estimates. [PB Tech](https://www.pbtech.co.nz/product/TVSAM726565/Samsung-S90H-65-OLED-Glare-Free-4K-Vision-AI-Smart) supplied the dated price. [Tom’s Guide](https://www.tomsguide.com/tvs/oled-tvs/lg-c6-vs-samsung-s90h-after-testing-both-heres-the-oled-tv-to-buy) and [ChooseTV](https://www.choose.tv/us/tv/reviews/samsung/samsung-s90h-woled_AJI/65) tested overseas samples. The S90H uses a matte WOLED approximation. Panel type can differ by market, and the reflection width and strength are illustrative.

In the sample lounge, **Room → Wall art** lets you set the centre of the frames to your eye level, restore their original heights or clear the walls. Frames that would overlap the TV are set aside.

### Check the kitchen doorway

[Look at the kitchen doors](https://klaus.co.nz/apps/tv-room-simulator/?layout=original&view=doors) in the furnished example. Tap either leaf, or choose **Room → Kitchen doors**. Left and right are as you face the kitchen from the lounge. Both doors swing into the kitchen. On the floor plan, tap either dashed arc to open or close that door. Keep the path up to the doorway clear when placing furniture. The dining area beyond is scenery and is outside the editable plan.

### Test the light in a room

[Stand facing north at solar noon](https://klaus.co.nz/apps/tv-room-simulator/?layout=original&view=sun&camera=north&time=noon). In this example the heat pump and corner doors are on the north wall, on the right of the plan. The compass shows the direction you face, or the direction at the top of the floor plan. Red points north. The gold dot marks the sun while it is above the horizon. **Face north** returns you to a north-facing view.

[Try the sofa view after dark](https://klaus.co.nz/apps/tv-room-simulator/?layout=night&view=sun&camera=seat&clock=22:00). Drag down to look up at the ceiling. **Room lights** switches the downlights, wall light and any visible reading lamp together. You can change the time and blinds independently.

Use **TV brightness** in **TV**, **Sun** or the walkthrough’s **Light & detail** menu. Turn it down to 0% to check reflections, then bring the picture back up while a film plays. **Reset** restores the original picture at 65%. The slider is a relative preview. It doesn't predict the output of a particular TV. Both light settings are saved with the layout.

With **Sun** open, drag a blind vertically or slide a curtain sideways in the room. The sliders also work in plan view and show how much fabric is out of the way, as a percentage and a length in your chosen units. **Change coverings** lets you try a roller, curtains gathered on either side or a pair that opens in the centre. Save a layout to keep these settings.

The shadow masks, screen checks and TV comparison use the uncovered part of each pane, excluding the frame and central divider. Fabric is treated as opaque. The glass-clear percentage weights windows by area and gives a rough estimate of diffuse light. [SunCalc](https://github.com/mourner/suncalc) supplies the sun position. The daily peak check samples every ten minutes. A nearby roof, tree or cloud could change the result.

## Try eight viewpoints

Start with the [65″ U-shape](https://tv-room-simulator.hackhumanity.workers.dev/?layout=audience&view=sightlines), [65″ staggered rows](https://tv-room-simulator.hackhumanity.workers.dev/?layout=staggered&view=sightlines) or [77″ arc](https://tv-room-simulator.hackhumanity.workers.dev/?layout=arc&view=sightlines&camera=3d). Each loads eight example adults across one three-seater, two two-seaters and two chairs. **Fill all 9** adds the last viewer. Use **Undo** to return to a layout after trying a different one.

In the 77″ arc, select viewer 8 and use **Try spare seat**. This loads [the same group with a clear view](https://tv-room-simulator.hackhumanity.workers.dev/?layout=clear&view=sightlines&viewer=8). The viewer moves from the wingback to the second spot on the sand loveseat, which slides 5 cm farther from the screen. Five viewers meet every target. The other three have a side angle or sit too far back.

Each numbered line joins one seated eye point to the screen centre. Select a number, then **See view**. Select the TV or a seat, then drag its placement handle to update every sightline. The green floor area shows the horizontal viewing band within 35° of the centreline. The triangle shows how much of the selected viewer’s field the screen fills. The short line from their seat shows which way their body faces. In **Views**, **Match eyes** targets the group’s median seated eye level. Enter your own floor-to-eye measurements before choosing a console height. For a wall mount the height is to the centre of the display. The bracket position depends on the actual hardware.

Green means the screen fills 30°–40° horizontally, the viewer is within 35° of the screen normal, head turn is at most 35°, elevation is within ±15°, and all 153 sampled paths are clear. Amber indicates a miss or partial obstruction. Red flags a blocked centre, a viewer behind the TV, angles outside 22°–50°, turn or off-axis above 50°, or elevation beyond ±22°. [RTINGS](https://www.rtings.com/tv/reviews/by-size/size-to-distance-relationship) gives the 30°–40° viewing range. The other thresholds are planning choices. Head, shoulder and furniture shapes approximate visibility across a 17 by 9 grid. Red cells indicate hidden patches of the image. Placement suggestions check nearby furniture footprints. Check doors and walking routes separately.

## Explore the room

- [Movie night](https://tv-room-simulator.hackhumanity.workers.dev/?layout=night&view=people) starts with two people and an extra wingback. **People** adds viewers to empty seats and lets you move them, adjust height and look from their position. Seated eye height starts at the seat surface plus 43.5% of standing height. Replace that estimate with a measurement for fitting.
- **Room** adds and removes furniture. Select a high-back chair, patterned wingback, two-seater or three-seat sofa to inspect it or edit its dimensions. The initial dimensions are estimates. Use **Walk through the room** to move between viewpoints. Drag to look around and use W, A, S, D to walk and Q or E to change height.
- [Browse the sample books](https://tv-room-simulator.hackhumanity.workers.dev/?layout=original&view=books) by spine, cover or author. Click to pull one out, drag to turn it, then press Escape to return it. **Find on shelf** highlights the copy in its original slot. **Reading table** and notes are stored in this browser, separately from exported room layouts.

The public demo uses a sample collection of classics with original typographic jackets. The face-out browsing and reading table take inspiration from [Jem's Shelves](https://github.com/jem-computer/shelves). The app does not include full book texts. An optional owner-installed catalogue can link to bibliographic records and request an individual jacket from the [Open Library Covers API](https://openlibrary.org/dev/docs/api/covers) by ISBN. In a private collection the optional **Show Open Library covers** switch looks up visible titles as you browse and gives priority to your own cover photos. Only ISBNs are used for the requests. Catalogue jackets can be from other editions.

## Make it your room

Use **Plan my room** for a rectangular space. Dimensions, placements and city selections stay in local browser storage. You can export geometry and save layouts separately. A shared app link will not recreate your local draft.

### Optional detailed modelling from photos

1. [Fork the repo](https://github.com/klausbrave/tv-room-simulator/fork) or [download the source](https://github.com/klausbrave/tv-room-simulator/archive/refs/heads/main.zip). A public fork is visible to everyone. Keep personal files in a local copy or a separate private repository.
2. Open your copy in a coding agent that can see images. Give it the prompt below. You can answer its questions in stages.
3. Attach your photos and dimensions **to your own agent**. For local work you can put them in the ignored `private/` directory. Keep raw photos, footage, addresses and original plans out of `public/` and out of Git. Your agent provider's usual privacy and usage terms apply.

### Paste this into your agent

> Help me recreate my lounge in TV Room Simulator. Read README.md and AGENTS.md. First ask me for photos of all four walls, wide shots from every corner, a seated view towards each possible TV wall, and measurements. Tell me which references would resolve any gaps. Make a measured plan, flag estimates, and check scale against a second known length. Adapt the supplied room template in my copy. Keep the original demo intact as a reference. Run it locally, check 2D, 3D, the sofa view and speaker placement, and compare seating, screen sizes, daylight and trade-offs on my two best walls. Keep my images and home details private. Ask before publishing anything.

### What to capture

| Reference | What helps |
| --- | --- |
| Four corners | One wide shot from each corner at chest height. Show the floor, ceiling and both adjoining walls. Use the normal 1× lens where possible. |
| Each wall | A straight-on photo plus an overlapping angle. Include doors, handles, trim, windows, heaters, sockets and curtain stacks. |
| The seat | Sit normally. Take a photo from eye height looking towards each candidate wall. Measure floor to eyes and eyes to wall. |
| Scale | Inside wall lengths and ceiling height, then one independent reference such as sofa width. Specify the exact endpoints, such as the **top back** versus **outer arms**. |
| Fit | Measure uninterrupted width between trims, sill height, doorway widths and offsets from corners, cabinet depth, sofa footprint, screen model and speaker positions. |
| Optional | A redacted, dimensioned floor plan or a slow walk around the perimeter. Number each wall and tell the agent which furniture can move. |

Remove mail, faces, family photos, reflections and location metadata from anything you share. A rough first model is useful. Measure a tight gap in person before ordering.

## Run locally

Use Node.js 22.12+ or 24 and a current browser with WebGL 2.

```sh
git clone https://github.com/klausbrave/tv-room-simulator.git
cd tv-room-simulator
npm ci
npm run dev
```

Open the address printed by Vite. Add `?example=1` to load the [small second room](examples/studio.json) without changing files. Replace `src/room.json` with your adapted copy of that template to make it the default. Restore `{"showcase":true}` to return to the original lounge.

```sh
npm test
npm run build
npm run preview
```

The build is a static `dist/` directory. Serve it over HTTP or HTTPS so the model loader can read the assets.

**ChatGPT Sites** · If Sites is available to you, give your agent a clean copy of the project and ask it to run `npm ci` and `npm run build`, then use `dist/` as the static directory for a private Site. Ask it to test WebGL, the model files and playback in preview and confirm the audience before sharing. Leave source photographs and personal measurements that are not needed for the model out of the Site. Rendered geometry and room dimensions are visible to anyone who can load a published build.

## Controls

- **3D room** orbits when you drag, even when you start on furniture. Click or tap an item to show its tools. Drag **Move** to reposition it, or tap **Move** for small steps. Drag **Rotate** left or right, or tap it for a 90° turn. Rotation snaps within 6° of a wall. Hold Shift to turn freely. Select **Inspect** to see the item up close, or **Books** to open a selected bookcase. Click the check mark or empty space to finish.
- **Wall mount** replaces Move and Rotate with **Slide** along the wall and **Height** for raising or lowering the screen. The dimension line in 3D measures from the floor to the screen centre. Tap either handle to nudge it. Escape during a drag cancels it. Each finished drag takes one undo step.
- **Aim TV** opens the wall mount’s **Swivel** and **Tilt** controls. Drag horizontally to swivel or vertically to tilt. Tap a handle for 1° steps, or hold Shift for 5°. **Face seat** aims at the selected viewer’s eyes once. Try a different seat to check the result for someone else. **Reset angles** folds the TV flat and **Position** returns to the slide and height controls. On phones the controls sit below the room.
- The adjustable mount is an estimate with 45° of swivel each way and 15° of tilt up or down. Check the actual bracket, required reach and clearances before buying. Aiming can change reflections and off-axis viewing. If viewers still have to turn their heads or look up, try moving the seats or lowering the TV.
- **Floor plan** shows the footprint, openings and sightlines. Drag to pan. Select an object and use the arrow keys for 1 cm nudges or hold Shift for 10 cm. With feet and inches the steps are 1 in and 1 ft. For a wall-mounted TV, Up and Down change the height. The **Room** tab also has numeric position fields.
- **Sofa view** starts at the selected eye position. Choose a seat, adjust eye height and compare the previous size as a dashed outline. Readings stay anchored to the seat while you explore.
- **Walk** steps inside. Press W or S to move forward or back from 3D room or Sofa view, A or D to sidestep, Q to lower the camera and E to rise. Hold Shift for speed. Drag to look or select Mouse look to turn without dragging. The wheel makes small steps. On touchscreens, hold an arrow to walk and use Up and Down to adjust eye height. Escape releases the pointer and Escape or Home returns to your previous view. The camera checks approximate furniture bounds at eye height. It can pass above low objects.
- **Glass blocks** in the walkthrough shows the hall sidelight. Each block bends light through two pressed glass shells separated by air. The material uses a shared room reflection and a simplified view of the adjoining hall. The profile, gap and refractive index are visual estimates. They do not enter the TV glare calculations.
- **TV** offers ten sizes from 42″ to 98″. Switch between wall mounting and an adjustable console. The layout menu includes a bookcase-wall option. **Fit 30°** and **Fit 40°** move the sofa. Check the overlap warnings.
- **Play on TV** shows silent NASA footage. Choose the file icon for a local video. Your file stays in the browser and is excluded from layout saves. H.264 MP4 is a useful starting point. The built-in clips also have a short frame-based fallback.
- **Sound** switches between a soundbar and two speakers. Select a speaker and drag **Move** in plan or 3D. The sliders place a new symmetric pair. The animation shows slow wavefronts. Timings use direct distance and single wall reflections at an assumed 343 m/s. The four-wall approximation ignores absorption, openings, furniture, speaker dispersion and room modes. It cannot predict sound quality.
- **Layouts** stores three alternatives in this browser and exports small JSON files. A saved layout belongs to the room used to create it. The included lounge also has optional Feng shui and Vastu overlays in the Room tab.

## How to read the numbers

Distance runs from the selected eye point to the screen centre. Screen angle is the horizontal angle between the two display edges. Off-axis is measured from the TV face normal. Head turn is measured from the sofa's forward direction. A positive vertical angle looks up. The view is a perspective comparison, so screen pixels are not life-size.

All ten diagonals reference individual [Samsung New Zealand models](src/screens.json), including cabinet dimensions, stand lift, base footprint, weight and VESA pattern. Base models assume 6 mm of bezel per side. The additional picker models use nominal 16∶9 active width, limited to case width. [Samsung’s sizing guide](https://www.samsung.com/nz/tvs/tv-buying-guide/what-size-tv-should-i-get/) uses 1.2 times the diagonal for an immersive picture. Its [height guide](https://www.samsung.com/us/support/answer/ANS10006945/) recommends measuring seated eye level. Hardware and stand shapes are illustrative. Confirm real wall clearances, support, mounting points and weight limits separately.

### What the rendering can show

Upholstery, carpet, timber, paint and metal use scale-dependent detail in object space. As in [Mapsynth](https://github.com/xirtus/Mapsynth), fine detail fades below the pixel footprint. The material code is original. Glass uses an approximate [Fresnel response](https://phys.libretexts.org/Bookshelves/Optics/BSc_Optics_%28Konijnenberg_Adam_and_Urbach%29/01%3A_Basic_Electromagnetic_and_Wave_Optics/1.10%3A_Reflection_and_Transmission_at_an_Interface) with a nominal refractive index of 1.5. The exterior is illustrative.

In Sun, the screen traces first-wall rays at each rendered fragment for the selected eye. Sampling 153 points separately gives approximate visible and illuminated areas. No weather, room-side reflection blockers, slat gaps or neighbouring buildings are inferred. Direct sun and a mirror path are separate tests. For tested 65″ models, the preview fits a cosine-power curve to straight ahead and one overseas 45° measurement. Losses beyond that angle are extrapolated. The coating spread, reflected intensity and nominal UHD grid are illustrative. The app cannot reproduce measured HDR, subpixel masks, coating chemistry, black levels or a calibrated display on the visitor’s screen.

## Contributing

Read [AGENTS.md](AGENTS.md) for the room schema, file map and checks. No hosted service is necessary. Please use fictional dimensions and non-identifying assets in examples and pull requests.

## Licence and credits

The code and original modelling work are available under the [MIT licence](LICENSE). [Third-party notices](public/third-party.txt) cover Three.js, meshoptimizer, Lucide, Manrope, SunCalc and the [CC0 materials from Poly Haven](https://polyhaven.com/license). The sample room contains stylised materials, including textile details derived from the owner's lounge.

The TV still is [Mitre Peak, Milford Sound](https://commons.wikimedia.org/wiki/File:Mitre_Peak_Milford_Sound_NZ_(13421096135).jpg) by Bernard Spragg. NZ (CC0).

Media retain their source terms and are excluded from the software licence. The included silent excerpts and their lower-frame-rate previews come from [Earth, Our Home](https://svs.gsfc.nasa.gov/14318/) by NASA’s Goddard Space Flight Center and [Ingenuity’s first flight](https://science.nasa.gov/resource/first-video-of-nasas-ingenuity-mars-helicopter-in-flight/) by NASA/JPL-Caltech/ASU/MSSS. See [NASA media guidance](https://www.nasa.gov/nasa-brand-center/images-and-media/) and [JPL use terms](https://www.jpl.nasa.gov/jpl-image-use-policy/). No endorsement is implied.
