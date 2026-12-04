# Yas Marina tracing kit (QGIS)

This kit is for tracing the real 2026 Yas Marina Circuit on satellite imagery in QGIS. The exporter turns your traces into the model's run-off areas, kerbs, barriers and pit lane.

## Files

| File | What it is |
|---|---|
| `yas_trace_kit.gpkg` | GeoPackage holding the reference layers (`ref_*`) and the empty layers you draw in (`trace_*`). This is the only file you need to send back. |
| `setup_qgis_project.py` | Sets up QGIS for you: satellite basemaps, drop-down lists, colours, labels and snapping. |
| `kit_transform.json` | Conversion between model metres and lat/lon. Not needed for tracing. |

All layers are in WGS84 (EPSG:4326). QGIS reprojects them onto the basemap automatically.

## 1. Set up (5 minutes)

1. Install QGIS 3.28 or newer, if you don't have it.
2. Open QGIS with an empty project.
3. Go to **Plugins → Python Console**, then click **Show Editor** (the notepad icon).
4. Click **Open Script**, choose `setup_qgis_project.py`, and press **Run** (the green triangle).
5. You should now see:
   - satellite imagery,
   - a dashed pink centre line labelled every 50 m (`… m`),
   - yellow stars for T1–T16,
   - red, orange and yellow boxes marking the priority areas.

   The project is saved as `yas_trace_project.qgz`. Next time, just open that file.

**If the script fails:**
1. Drag `yas_trace_kit.gpkg` into QGIS and select all layers.
2. In the Browser panel, add **XYZ Tiles → New Connection** with this URL:
   `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}` (max zoom 19).
3. Turn on snapping: **Project → Snapping Options → All layers, vertex and segment, 12 px**.

Without the script there are no drop-down lists, so type the values exactly as written below.

**Imagery:**
- The Esri basemap is the 18 October 2025 capture, and it already shows the current layout.
- Google Satellite is included and switched off; it may be newer or older.
- Use whichever is newest and sharpest where you are working, but **don't switch sources within one corner**. They can be offset from each other by a few metres.
- Write the source you used in `trace_info` → `imagery_used`.

## 2. How to draw

- Toggle editing on a layer with the pencil icon. Add features with Ctrl+. (lines and polygons) and finish a shape with a right-click.
- Zoom in to about **1:500** or closer. Accuracy of about half a metre is ideal.
- Left and right always mean **as seen by a driver going round the lap**. The lap runs anticlockwise, in the direction the distance labels increase.
- Draw lines in the driving direction where you can. It isn't critical.
- Save often: the save icon, or Ctrl+S on the layer.
- The pink centre line is only a guide. **Trace what you see on the image, not the pink line.** It is off by up to 4 m in places.

## 3. What to trace

Work through the priority-1 areas first (red boxes): **Turn 1, Turn 5, Turns 6–7, Turn 9, and the hotel/marina section**. Then do priority 2 (orange) and priority 3 (yellow).

### `trace_track_edges`: both asphalt edges (most useful)
- Draw one line along each edge of the racing surface: the outer edge of the white edge line, where the kerb begins.
- `side` = `left` or `right`.
- Long lines are fine. Break a line wherever the pit entry or pit exit joins.
- If time is short, do at least these three corners: **Turn 6 (about 2510–2550 m), Turn 7 (2580–2610 m) and Turn 12 (4240–4270 m)**. In the model these corners are too sharp, and your edges will fix them exactly.

### `trace_runoff`: every surface between the track edge and the barrier
Draw polygons from the **track edge** (snap to your edge lines) out to the **barrier or wall**. Polygons must not cover the track itself, and neighbouring polygons should share edges without overlapping.

| `type` | Use for |
|---|---|
| `blue` | plain Yas-blue (teal) painted asphalt |
| `blue_stripes` | blue run-off with the darker teal stripes (e.g. under the West Grandstand at Turn 6, and the hotel section) |
| `grey` | ordinary grey asphalt run-off |
| `sand_paving` | the beige/tan paved strips (e.g. outside the hotel-section corners) |
| `grass` | real grass only |
| `gravel` | gravel traps |
| `old_tarmac` | old or alternative-layout track tarmac (e.g. inside the Turn 5 hairpin, infield) |
| `paving` | paddock, plazas, hotel podium: paved areas that are not run-off |

Notes for specific corners:
- **Turn 5 hairpin:** trace the blue band on the outside separately from what is on the inside (grass versus old tarmac).
- **Green patches north-east of the track:** if an area is car park or road, leave it untraced or mark it `paving`. Only trace `grass` where there really is grass.

### `trace_kerbs`: every kerb, inside and outside
- Draw a line along the **middle** of each kerb strip, from where it starts to where it ends.
- Fields:
  - `type`: `flat` (painted kerb at track level), `pyramid` (raised serrated exit kerb behind the flat one) or `sausage` (round raised kerb).
  - `colour`: `red_white` normally. Use `green` only if it really is green.
  - `side`: `inside` or `outside` of the corner.
  - `width_m`: rough width. Use the QGIS measure tool, or estimate it (flat kerbs are usually about 1–1.5 m).
  - `turn`: e.g. `T9`.
- Please check these specifically, and leave a `note` if a kerb is or isn't there:
  - **Turn 1:** is there a kerb on the **right** at about **190–230 m** (before turn-in)? The model has one; I think it's wrong. Also trace the **outside exit kerb** at about **300–440 m**.
  - **Turn 6:** is there a kerb on the **right** at about **2470–2495 m**?
  - **Turns 3 and 4:** the model has one long right-side kerb from 608 to 812 m. Trace the real separate kerbs.
  - **Outside exit kerbs** at Turns 1, 5, 9, 13, 14 and 16.
  - **Raised (pyramid) exit kerbs** at Turns 5, 9, 12, 13, 14 and 15, if visible. They show as a slightly different strip just behind the flat kerb.
  - **Pit entry:** is there any **green** kerb near the pit entry, around Turn 16 / the pit entry split? From the Esri image I think it is all red/white.

### `trace_barriers`: walls, Armco, Tecpro and fences
- Draw along the **track-facing side** of each barrier.
- `type`: `concrete`, `armco`, `tecpro_red`, `tecpro_white`, `tyres`, `catch_fence` or `pit_wall`.
- `fence_on_top` = `yes` where a catch fence stands on top of the wall. Most walls in the hotel/marina section have one.
- Draw a free-standing catch fence that isn't on a wall as its own `catch_fence` line.
- Draw Tecpro blocks (red and white soft barriers, usually at the end of a run-off) as separate short lines **in front of** the wall.
- `height_m` is optional. Fill it in only if you know it.
- Priority: the hotel/marina section (walls between the track and the water and around the hotel), then the outer edges of the Turn 1, 5, 6–7 and 9 run-offs.

### `trace_pitlane`
| `type` | Line |
|---|---|
| `pit_wall_face` | track-side face of the pit wall |
| `garage_front` | front line of the garages |
| `fast_lane_line` | the painted line between fast lane and working lane |
| `pit_entry_edge`, `pit_exit_edge` | both edges of the entry and exit roads |
| `tunnel_portal` | a short line across each mouth of the pit-exit tunnel under Turn 1 |
| `speed_line` | the pit speed-limit lines across the lane |

### `trace_points`
- `pit_exit_merge`: the point where the pit exit lane rejoins the track. Please check whether it is around Turn 2–3, which is earlier than the model has it.
- `pit_entry_split`: the point where the pit entry leaves the track.
- `floodlight_mast`: mast positions, if you can see them (bases or long shadows). Add `height_m` if you know it.

### `trace_info`
Open its attribute table and fill in `traced_by` and `imagery_used`.

## 4. Send it back

Save all edits, close QGIS (this flushes the GeoPackage), then send me **`yas_trace_kit.gpkg`**. You can upload it in the chat or put it back in this folder in the repo.

I check the traces against the model when I import them, including correcting a constant offset between your imagery and the model. Then I rebuild the GLB through `export_yas_marina_glb.js`.

Partial traces are fine: every corner you do replaces the generated version, and the rest stays as it is.
