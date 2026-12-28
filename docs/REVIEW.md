# Where should everyone sit?
TV Room Simulator · Adversarial product and usability review · 28 December 2026

**Try the spare seat before buying a larger TV.** In the 77″ arc, moving the eighth viewer to the sand sofa and sliding it 5 cm clears all eight sightlines. Three people still miss a viewing target. Two sit well off to the sides and one is too far away. The biggest screen in the picker helps fewer people meet all the targets in this arrangement.

## What the score misses

I ran four layouts at ten screen sizes with eight and nine adults. These 80 cases hold the seats in each preset fixed while changing the TV. The numbers below count viewers who pass the angle, head turn, elevation and obstruction checks with eight people seated.

| Seating | 42″ | 48″ | 50″ | 55″ | 65″ | 75″ | 77″ | 83″ | 85″ | 98″ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| U-shape | 0 | 0 | 0 | 0 | 3 | 3 | 3 | 2 | 2 | 0 |
| Staggered | 0 | 0 | 0 | 0 | 4 | 2 | 2 | 1 | 2 | 1 |
| Arc | 0 | 0 | 0 | 0 | 1 | 3 | 5 | 4 | 4 | 3 |
| Arc with spare seat | 0 | 0 | 0 | 0 | 1 | 3 | 5 | 4 | 4 | 3 |

- **A tie hides a blocked picture.** At 77″ both arcs have five viewers in range. In the original arc, seat 8 loses 40 of 153 sampled paths behind seat 6. With the spare seat, all paths clear. Add the ninth viewer and that person loses 35 paths. In the staggered 65″ plan, viewer 5 loses 24.
- **A pass can be fragile.** Move the green sofa 5 cm back in the clear 77″ example. Two fields fall just below 30°, reducing the count from five to three. The visual change is small. The picker now flags a result within half a degree of the field limits.
- **The weakest seats need different fixes.** With the spare seat, 4 and 8 sit 47.5° and 49.1° off the TV axis. Move them inward if possible. Turning a chair helps the neck but leaves its angle to the panel unchanged. Seat 7 sees 25.4° of picture at about 3.6 m. Try moving it closer and retest the person behind it.
- **Comfort varies.** The [30° to 40° field](https://www.rtings.com/tv/reviews/by-size/size-to-distance-relationship) is a starting point. The app uses 35° limits for head turn and off-axis viewing, and 15° for vertical angle. These are adjustable design assumptions in the code. A zero means no seat passes every test. It does not mean nobody can enjoy a film.

## Buy size, brightness or blinds?

**Size first for small text.** At the same central seat about 3.06 m away, changing 65″ to 77″ increases horizontal field from about 26° to 31°. Equally scaled text is roughly 18% taller. A premium 65″ coating cannot enlarge it. Use the [height guide](https://www.samsung.com/us/support/answer/ANS10006945/) and measure eye level seated normally. Subtract half the case height and the lift of the feet for console height. For a mount use the intended centre height, then check the actual bracket drawing.

**Try one blind.** With the 77″ LG C6 in the clear arc, the front deck blind removes the reflection path for seat 2, from 12 of 153 samples to zero. Closing both deck blinds reduces the number of seats with any window path from five to two. The side window blind alone changes seat 4 from 80 samples to 19. These counts describe possible locations of bright windows on the screen. A day without direct sun on the panel can still show a reflection.

**Pay for the weakness you can see.** Among the example listings, the LG G6 costs NZ$1,403 more than the same-size C6. Its [standard-video 10% patch measurement](https://www.tomsguide.com/tvs/oled-tvs/lg-g6-oled-tv-review) was 658 versus 355 nits. That 85% increase applies to this pattern. It cannot predict a full-screen sports broadcast. The [Samsung S95H](https://www.rtings.com/tv/reviews/samsung/s95h-oled) spreads bright reflections across its matte surface. With strong ambient light the [LG G6](https://www.rtings.com/tv/reviews/lg/g6-oled) can keep blacks darker. Compare the actual sets with dark footage and a light behind you, then move to your widest viewing angle.

| 65″ family | NZ listing | Tested panel | Brightness lost at 45° |
| --- | --- | --- | --- |
| Samsung QN80H | NZ$1,875 | Mini LED backlit VA LCD, satin | [83%](https://www.choose.tv/us/tv/reviews/samsung/samsung-qn80h_AIW/65) |
| LG C6 | NZ$3,185 | WRGB OLED, glossy | [33%](https://www.choose.tv/us/tv/reviews/lg/lg-oled-c6-woled_AJK/65) |
| LG G6 | NZ$4,588 | Tandem WRGB OLED, glossy | [28%](https://www.choose.tv/us/tv/reviews/lg/lg-oled-g6-g64lw-g66ls_AIN/65) |
| Samsung S95H | NZ$4,641 | QD-OLED, matte | [10%](https://www.choose.tv/us/tv/reviews/samsung/samsung-s95h_AKN/65) |

The [catalogue](https://github.com/klausbrave/tv-room-simulator/blob/main/src/models.js) links each NZ manufacturer sheet, retailer listing and overseas test. Prices are snapshots from 28 December 2026. Enter current quotes in Compare TVs. The panel builds and side-view readings refer to the tested samples. They can differ by size or region. The 75″ QN80H and 77″ C6 do not inherit the 65″ brightness numbers. The model makes no claims about proprietary layers, coating chemistry or absolute light output in your home.

## Usability findings and changes

The review used expert walkthroughs, automated geometry checks, Chromium and WebKit at desktop and phone widths. No customer interviews or moderated sessions have been run.

| Where the journey broke | Change in this release | What to check next |
| --- | --- | --- |
| A renter had to edit files to start. | Plan my room accepts dimensions and openings with a live sketch. The sample and personal draft stay separate. | Watch a new user measure a window from the correct corner. |
| The TV size controls dominated placement. | Compare walls offers a stand or mount, a fixed or movable sofa, reasons for exclusions, power point and a shopping note. | Test whether someone can identify a rejected wall without help. |
| Fit 30° could put the green sofa through another seat. | Reject conflicting moves and explain the collision. | Verify circulation after a real delivery. |
| Trying the spare seat reset a chosen 65″ TV to 77″. An empty chair could hide more picture than an occupied one. | Preserve measurements and split seat backs from cushions consistently. | Test reclining and unusual seat shapes. |
| A group score hid the worst view. | Show clear views separately, the weak seat, individual ray maps and borderline fields. | Allow the household to prioritise a main seat. |
| Daytime viewing and panel price were disconnected. | Pin a comparison, change one variable, scrub local time, select a seat and shade individual openings. | Validate against a real room at morning, noon and sunset. |
| Screen sparkle and plain glass hurt trust. | Use fragment-level reflection paths, a separately sized active image, a nominal UHD grid and view-dependent window glass. | Compare against a grey chart and measured screen reflection. |

The [Green Chair Apartment](https://green-chair-apartment.williamzxng.chatgpt.site/) sets a useful visual reference for contact shadows, fabric and exterior depth. The planner keeps furniture movable. It uses procedural detail that fades with projected pixel size, informed by [Mapsynth](https://github.com/xirtus/Mapsynth), and [Poly Haven](https://polyhaven.com/license) surface maps and garden scenery. The garden is decorative. It does not obstruct the modelled sun. The lighting is an approximation. Display brightness uses a curve fitted to two points and holds the 45° value beyond that angle.

## What to build next, in order

1. **Check access before recommending a purchase.** Add door swings, connected walking routes, delivery turns, fixed heaters and furniture locks. Reject a layout if it blocks the only entrance. Today the comparison checks a 60 cm strip by each door.
2. **Look for robust arrangements.** Search several movable seats together and rerun with a ±5 cm position and eye-height variation. Surface layouts that work across that range and show trade-offs for the worst viewer. Today the search samples the longest solid run on each wall and one movable sofa.
3. **Model the difficult rooms.** Add recesses, angled walls, bay windows and multiple sockets with cable paths. A straight-line floor distance is a lower bound. Let people check the reach and stops of a specific bracket against the estimated swivel and tilt.
4. **Calibrate daylight and surfaces.** Include overhangs, nearby buildings, translucent blinds and measured ambient light. Use size-specific reflectance and off-axis curves when published. Verify screen glare against photographs and a light meter.
5. **Make second-hand shopping comparable.** Save several sofa candidates with external dimensions, delivery clearances and prices. Compare total spend including console, bracket and shades.
6. **Validate sound and ease of use.** Check the [midband decay estimate](https://www.montana.edu/rmaher/eele217_sp13/reverberation_time.pdf#page=3) against real rooms before modelling bass modes. Run the five-person usability test in the PRD and repeat on older phones.
