# Prompt: make the standalone Yas Marina 2026 model match real life

Give your AI the `yas-marina-2026` folder, the 14 screenshots from this zip (01_overview.png … 14_grandstand_roof.png) and the text below. The screenshots were taken in the original web viewer and show the same model. Each one has red boxes A, B, C…, and the fixes refer to them as, for example, "02-A".

---

You are working on my **standalone 3D package of Yas Marina Circuit, Abu Dhabi (2021-onwards F1 layout)** in the folder `yas-marina-2026/`. Make the model as close to the real circuit as possible.

## The package (read this first)
- `yas-marina-2026.glb`: glTF 2.0 binary, 1 unit = 1 m, Y-up, +X = east, −Z = north, XZ centred at (0, 0). It has 40 named layers (meshes), for example `MainTrack_Kerbs`, `Env_YasBlueRunoff`, `Barriers_Concrete`, `Buildings_Glass`. See `metadata.json` for the full list.
- `centerline.json`: 2,652 points `[x, y, z]`, about 2 m apart. **Point index ≈ distance into the lap ÷ 2**, starting at the start/finish line and driving anticlockwise.
- `pitlane.json`: 571 points plus `tunnel_index_ranges: [[322, 362]]`. These are pit-lane point indices, which is 644–724 m along the pit lane.
- `metadata.json`, `README.md`, `index.html` (Three.js r170 viewer in `lib/`), `start-viewer.bat` / `start-viewer.sh`.
- The GLB was generated with the exporter script from my original multi-track project. **The exporter is at `./export_yas_marina_glb.js` (in the root of `yas-marina-2026/`), not in `tools/`.** README.md still says `tools/`; ignore that. Run it from the package root with `NODE_PATH=$(npm root -g) node ./export_yas_marina_glb.js`.
- **Before changing anything, run the exporter once.** Check that it rebuilds `yas-marina-2026.glb` without errors. If it needs data files from the original project (track data, `osm/`, `osm2/`, `dem/`, `lid/`, `models/` for `ae-2009`), tell me which ones are missing. Don't invent data. When it works, update the path in `README.md` to `./export_yas_marina_glb.js`.

**How to make changes:**
- **Preferred:** make each fix in `./export_yas_marina_glb.js` and re-run it to rebuild the GLB. This matters most for banking, corner smoothing, kerbs, run-off shapes and the pit lane, because the exporter rebuilds the track, kerbs and lines together.
- **Only if the exporter can't run:** write a Node build script, for example `./fix_yas_marina.mjs` using `@gltf-transform/core` + `@gltf-transform/functions`. It should read `yas-marina-2026.glb`, change or replace the named layers listed in each fix, and write the result back.
- Use the layer names as anchors and keep them, plus the 1:1 scale, axes and origin, so the model still opens in Blender, Unity, Unreal and Godot.
- After every change, update `centerline.json`, `pitlane.json`, `metadata.json`, `README.md` and `index.html` where they mention the same thing.

**Scope (important):**
- Keep the island/map area as it is (about ±560 m × ±1,020 m). Do NOT add Ferrari World, Yas Mall, Yas Plaza hotels or anything else outside the circuit.
- Buildings should only be the circuit's own buildings (pit building, paddock team buildings, grandstands, race control and media centre) plus the W Abu Dhabi hotel that spans the track.
- Don't move the centre line except where a fix below says so. It already follows the 2021 layout to within about 4 m.

Corner positions are given as **distance into the lap (centerline index)** and **model coordinates (x, z)**.

## 1. Track data and text

**1.1 Lap length (01-A)**
- Now: `index.html` (the "5.304 km" stat), `metadata.json` and `centerline.json` (`lap_length_m: 5304.35`) all say 5.304 km.
- Must be: **5.281 km**, the official length. Show 5.281 km in `index.html`, `README.md` and `metadata.json`. In `centerline.json`, keep the measured value but add `"official_lap_length_m": 5281`, or fix the overshoot from 1.3 so the measured length comes close to 5,281 m.

**1.2 Turn 9 banking (05-A)**
- Now: `MainTrack_Asphalt` is flat across its width at Turn 9.
- Must be: Turn 9 is the banked, fast, open left-hander that replaced the old Turns 11–14 in 2021. It runs from 3,510 to 3,780 m (index 1,757–1,892, from (311, 855) to (325, 704)).
- Bank it **6°, with the outside (right-hand side) raised**, with smooth transitions in and out. Move the matching kerbs, white lines and run-off edges with it (`MainTrack_Kerbs`, `MainTrack_WhiteLines`, `Env_*`).

**1.3 Sharp corners in the centre line (04-A, 07-A)**
- Now: there are near-vertex kinks at:
  - Turn 6: radius about 10 m, 2,511–2,549 m (index 1,256–1,276, around (−402, 249) to (−388, 274))
  - Turn 7: about 12 m, 2,580–2,611 m (index 1,292–1,308, around (−356, 269) to (−333, 282))
  - Turn 12: about 8 m, 4,238–4,267 m (index 2,122–2,137, around (−22, 497) to (−10, 477))
- Must be: smooth, realistic arcs. The real Turns 12–15 were opened up in 2021. Re-spline only these sections (move them at most a few metres), update `centerline.json`, and rebuild the track, kerb and line meshes there.

**1.4 Pit lane width mismatch**
- `README.md` says the pit lane is 8 m wide, but `pitlane.json` says `pit_width_m: 4`. See 5.3 for the real width, and make all files agree.

## 2. Kerbs (`MainTrack_Kerbs`, `Env_Kerbs_Red`, `Env_Kerbs_White`, `Env_Kerbs_Green`) (02-A, 03-B, 06-A)
Real Yas kerbs are red and white (the circuit paints red, white and ivory plus Yas blue), so keep the red/white materials.
- **2.1 Add outside exit kerbs.** Almost every corner only has an inside apex kerb. Add exit kerbs on the outside at least at:
  - Turn 1: 300–340 m, index 150–170, (258, 24) → (249, −15), right side
  - Turn 5: 1,371–1,420 m, index 686–711, (−51, −835) → (−67, −788), right side
  - Turn 9: 3,780–3,850 m, index 1,892–1,927, (325, 704) → (255, 699), right side
  - Turns 13, 14 and 16
- **2.2 Add raised "pyramid" exit kerbs** behind the flat kerbs in the corners changed in 2021 (Turns 5, 9 and 12–15), as a separate, slightly raised strip.
- **2.3 Remove two suspicious entry kerbs** on the outside before turn-in:
  - Turn 1 at 192–230 m (index 96–115, right side)
  - Turn 6 at 2,470–2,494 m (index 1,235–1,247, right side)

  Check both against satellite imagery.
- **2.4 Split the single kerb** that runs from 608 to 812 m (index 304–406, right side) into separate kerbs for Turn 3 and Turn 4.
- **2.5 Check `Env_Kerbs_Green`** near the pit entry (x −292…−164, z 140…172) against satellite imagery. Keep it only if the real kerb there is green.

## 3. Run-off areas (`Env_YasBlueRunoff`, `Env_GreyRunoff`, `Env_Grass`)
- **3.1 Colour (02-D, 06-B).**
  - Now: `Env_YasBlueRunoff_Mat` baseColorFactor = `[0.013, 0.156, 0.552]` (linear), which is about sRGB `#1E6FC3`, too bright and too purple-blue.
  - Must be: **Yas blue, Pantone 321 (≈ sRGB `#008C95`)**, a deeper blue-green that matches the sea. Set baseColorFactor to about **`[0.0, 0.262, 0.301, 1]`** (linear). Keep the white edge lines (`MainTrack_WhiteLines`) along both track edges and the pit lane.
- **3.2 Shapes.** Now: the run-off outlines come from generated, fixed widths. Must be: trace the real outlines of blue asphalt, grey asphalt, grass and gravel from a recent satellite image. At least do Turns 1, 5, 6–7, 9 and the hotel/marina section.
- **3.3 Turn 5 hairpin (03-A).** Now: one solid `Env_YasBlueRunoff` block fills everything between the track and the North Grandstand, inside and outside the hairpin. Must be: a blue band on the outside, with the inside of the hairpin split into grass and the old track tarmac as it really is.
- **3.4 Keep** the striped blue run-off of Turn 6 that runs under the West Grandstand (04-B). It's real; only fix the colour.

## 4. Barriers (`Barriers_Concrete`, `Barriers_Armco`, `Barriers_RedTecpro`, `Barriers_WhiteTecpro`, `Barriers_CatchFencing`) (05-B, 07-B, 08-A, 12-A)
- Now: the barrier lines were placed by a formula (a fixed distance from the centre line, pushed out at corners), not at the real wall positions. Along the marina the run-off ends in the water with no wall (08-A), and from above the barriers read as thin flat lines (12-A).
- Must be:
  - **Hotel/marina section (Turns 10–15, see 07-B and 08-A):** `Barriers_Concrete` walls close to the track with `Barriers_CatchFencing` on top, between the track and the marina water and around the hotel.
  - **Open corners (Turns 1, 5, 6–7, 9):** walls, Armco or fences at the real outer edge of the run-off, with red/white Tecpro where cars would hit at the end of each run-off.
  - Trace the positions from satellite imagery. Give walls about 1 m of height and catch fencing about 3–4 m, with posts.

## 5. Pit lane and Turn 1 tunnel (`PitLane_*`, `Turn1Tunnel_*`) (02-B, 02-C, 10-C)
- **5.1 Tunnel position is correct (02-B).** The pit exit dives under the track just after Turn 1 (pit index 322–362, around (253, 83) → (241, 30)) because there's no space outside Turn 1; keep it. Check that it has a proper ramp down and up, side walls, the track deck over it, and the bend inside the tunnel. Fill in whatever `Turn1Tunnel_PortalsAndWalls` / `Turn1Tunnel_Interior` are missing.
- **5.2 Rejoin point (02-C).** Now: the pit exit merges at about 700 m into the lap (index ~350), after Turn 3. Real: it rejoins on the left side around Turn 2 to Turn 3. Move the merge 100–200 m earlier if satellite imagery confirms, and update `pitlane.json`.
- **5.3 Pit lane width (10-C).** Now: 4 m. Must be: a full F1 pit lane (fast lane plus working lane in front of the garages, separated from the track by the pit wall), so several times wider. Rebuild `PitLane_Asphalt`, `PitLane_WhiteLines` and `PitLane_Walls` to match, and update `pit_width_m`.

## 6. Circuit buildings only (`Buildings_*`)
- **6.1 Pit building (10-B).** Now: it looks exactly like the Main Grandstand opposite (same white sawtooth canopy). Must be: a long pit building with garage doors (`Buildings_Garages`) facing the pit lane, the pit wall in front, and the paddock behind it.
- **6.2 Paddock / hotel podium (01-C, 04-C, 11-A, 12-B).** Now: a large flat light-grey area with no texture, where the triangles show in the shading. Must be: the F1 paddock with rows of team buildings, the paddock street, service roads, landscaping and textured paving. Fix the normals/shading so triangles don't show.
- **6.3 W Abu Dhabi hotel (07-C, 09-A).** Now: a solid white shape (opaque `Buildings_Glass` / `Buildings_Roofs`). Must be: two hotel blocks joined by a bridge over the track, under the signature free-form steel-and-glass **diamond-panel gridshell**. Model the gridshell as its own layer (for example `Buildings_HotelGridshell`) with a semi-transparent lattice material and emissive LED colour, so it glows at twilight.
- **6.4 Grandstands (14-A).** Now: low-poly, jagged triangular roofs. Must be: smooth roof canopies with visible seating rows (Main, North, West, South and Marina grandstands).

## 7. Ground and scenery (inside the current island only)
- **7.1 Dark-green patches (01-B, 03-C, 13-A).** Now: flat dark-green polygons (`Env_Grass` and/or the painted `Terrain_Island` texture) cover car parks and roads in the north-east. Must be: grass only where there's really grass; fix the drawing order or remove the bad polygons.
- **7.2 Old track tarmac in the infield (13-B).** `Env_AltTrackAsphalt` is real (alternative layouts). Keep it dark, without kerbs.
- **7.3 Floodlights (05-C).** `Floodlights_Poles` / `Floodlights_Heads` reach about 26 m. Check heights and spacing against photos (Yas Marina has one of the largest permanent lighting installations in sport, with very tall masts around the whole lap), and make sure no pole stands on the track or run-off.
- **7.4 Marina (09-B), optional.** Add moored yachts as a separate layer (for example `Marina_Yachts`).

## 8. Check when finished
1. `index.html`, `README.md` and `metadata.json` say 5.281 km.
2. Turn 9 is visibly banked from a low angle.
3. Every corner has inside and outside kerbs.
4. `Env_YasBlueRunoff` is Pantone 321 in real shapes.
5. Concrete walls and fencing line the marina and hotel section.
6. The pit lane is full width, and the tunnel has ramps after Turn 1.
7. No blank grey slabs or green patches remain.
8. There are no buildings beyond the circuit plus the hotel.
9. The GLB still loads in `index.html` and Blender, with all layer names intact, the scale 1:1, Y-up and −Z north.

Compare against a recent satellite image of Yas Marina Circuit (24.467 N, 54.603 E) for every item.
