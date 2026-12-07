# Yas Marina Circuit — 2026 Standalone 3D Package

This folder is a **100% standalone export** of the 2026 Yas Marina Circuit (Abu Dhabi Grand Prix), completely separated from all other F1 circuits so you can download and use it directly in other 3D apps, game engines, and telemetry tools.

## Included Files

| File | Description |
|---|---|
| `yas-marina-2026.glb` | Standard **glTF 2.0 binary** 3D model (`1:1` real-world metres, Y-up, `-Z` = north, XZ centered at origin `(0, 0)`). Includes all 45 cleanly named layers, PBR materials, and embedded textures. |
| `centerline.json` | Real 2026 F1 main track 3D centerline (`[x, y, z]` in metres, real OpenF1 elevation profile `0.0–10.9 m`), aligned 1:1 to `yas-marina-2026.glb`. Rebuilt to QGIS traces of both asphalt edges (outer edge of the white lines) on Esri World Imagery (2025-10-18): the centre line is the midline of the traced edges. Official lap length **5.281 km** (`official_lap_length_m: 5281`); the measured centre line is 5,295 m (`lap_length_m`). Real width varies along the lap (median 13.8 m, about 11.5 m through the hotel section): `track_width_profile_m` gives it at every point. |
| `pitlane.json` | 2026 pit lane 3D centerline, rebuilt to QGIS traces (pit wall face, garage fronts, entry and exit road edges, tunnel portals). The box section, from the pit-wall face to the garage fronts, is 12–16 m wide (`pit_width_m: 13.4`, the median), with the fast-lane line from the traces; the entry and exit roads are about 5 m wide (`pit_road_width_m: 4.9`). `pit_width_profile_m` gives the width at every point. Turn 1 underground tunnel index range `[329, 368]`. |
| `metadata.json` | Summary metadata (origin offset, bounding metrics, layer names, texture info). |
| `index.html` | Self-contained Three.js viewer (`./lib/` bundled inside this folder — zero external dependencies). |
| `start-viewer.bat` / `start-viewer.sh` | One-click local launcher for Windows / macOS / Linux (starts a local HTTP server and opens the viewer automatically). |
| `lib/` | Bundled Three.js r170 runtime (`three.module.min.js`, `OrbitControls.js`, `GLTFLoader.js`, `BufferGeometryUtils.js`). |

## Opening Locally

- **Windows:** Double-click `start-viewer.bat` (auto-opens in your browser with the `.glb` loaded).
- **macOS / Linux:** Run `./start-viewer.sh` (or `python3 -m http.server 8080` inside this folder and open `http://localhost:8080/`).
- **Direct double-click on `index.html` (`file://`):** Because browsers block auto-fetching local `.glb` files over `file://`, click **Open yas-marina-2026.glb** (or drag and drop `yas-marina-2026.glb` onto the page).

## Coordinate System & Scale

- **Turn 9 banking:** 6°, outside (right-hand side) raised, from 3,510 to 3,780 m (centre-line index 1,757–1,892) with 60 m transitions. Track surface, kerbs, white lines and run-offs all follow it.
- **Units:** `1.0 = 1 metre` (true 1:1 scale — F1 car `2.0 m` wide × `5.5 m` long fits exact real track & pit widths).
- **Axes:** Standard glTF 2.0 right-handed (`+X` = east, `+Y` = up, `-Z` = north).
- **Origin:** Centered cleanly at `(0, 0)` in XZ (`origin_offset_xz = [-4.56, -172.45]` relative to the multi-track web app).
- **Zero instancing extensions required:** All instanced meshes (palm trees, floodlight poles, start grid) are baked cleanly into standard glTF meshes with vertex colors preserved, ensuring universal compatibility.

## Named Layers inside `yas-marina-2026.glb`

- **Racing Track & Pit Lane:** `MainTrack_Asphalt`, `MainTrack_WhiteLines`, `MainTrack_Kerbs`, `PitLane_Asphalt`, `PitLane_WhiteLines`, `PitLane_Walls`, `PitLane_Kerbs`, `Turn1Tunnel_PortalsAndWalls`, `Turn1Tunnel_Interior`, `StartFinish_Line`, `StartGrid_Boxes`, `StartGantry_*`
- **2026 Run-offs, Kerbs & Connectors:** `Env_YasBlueRunoff` (Pantone 321; darker teal stripes where traced), `Env_GreyRunoff`, `Env_Grass`, `Env_AltTrackAsphalt` (old-layout tarmac), `Env_SandPaving`, `Env_Gravel`, `Env_PitEntrySandGore`, `Env_Kerbs_Red`, `Env_Kerbs_White`, `Env_Kerbs_Green` (pit entry), `Env_Kerbs_Orange` (small raised kerbs). Run-off shapes and kerbs come from QGIS traces; kerbs along the track edge are in `MainTrack_Kerbs`.
- **Barriers & Fencing:** `Barriers_Concrete` (1 m walls), `Barriers_RedTecpro`, `Barriers_WhiteTecpro`, `Barriers_CatchFencing` (see-through wire-mesh panels from 1 m to 4 m, standing on a 1 m concrete footing in `Barriers_Concrete`) + `Barriers_FencePosts` (posts every 4 m), all at traced positions; `Barriers_Armco` is empty: no Armco was traced, so the old generated strips (a few metres off the traced walls) were removed; the layer is kept so the layer list is unchanged.
- **Buildings (17 Yas Marina Landmarks):** `Buildings_Walls`, `Buildings_Roofs`, `Buildings_Trim`, `Buildings_Glass`, `Buildings_Garages`, `Buildings_HotelGridshell` (the W Abu Dhabi steel-and-glass shell: semi-transparent, with an LED emissive glow). Each building is coloured per layer with vertex colours (`COLOR_0`): pit building silver with teal Paddock Club glazing, grandstands white canopies over concrete stands, hotel white blocks under the silvery gridshell. In `Env_GreyRunoff`, the paddock and hotel podium areas (more than ~34 m from the track) are coloured as paving.
- **Terrain & Scenery:** `Terrain_Island`, `Terrain_CrustSkirt`, `Terrain_BottomCap`, `PalmTrees_Trunks`, `PalmTrees_Fronds`, `Floodlights_Poles`, `Floodlights_Heads` (128 masts at traced positions, heads facing the track)

## Importing into Other Apps

- **Blender:** `File → Import → glTF 2.0 (.glb/.gltf)` → select `yas-marina-2026.glb`. All 45 layers appear neatly under `YasMarina_2026` in the Outliner.
- **Unity:** Drop `yas-marina-2026.glb` into `Assets/` (requires `com.unity.cloud.gltfast` or `UniGLTF`). Scale is already `1 unit = 1 m`.
- **Unreal Engine:** Drag `yas-marina-2026.glb` into the Content Browser (built-in glTF importer converts metres to cm automatically).
- **Godot 4:** Drop `yas-marina-2026.glb` directly into `res://` — native glTF 2.0 support preserves all layers and PBR materials.
- **Apple VisionOS / RealityKit / Quick Look:** Convert directly with `xcrun usdz_converter` or Reality Composer Pro (`File → Import` `.glb` → export `.usdz`).
- **Three.js / Web:** Load directly with `GLTFLoader`.

## Regenerating

From the package root (the folder that holds `export_yas_marina_glb.js`, `web/` and `fixes/`):

```bash
NODE_PATH=$(npm root -g) node ./export_yas_marina_glb.js
```

The exporter builds the circuit from `web/` in headless Chromium, applies the Yas Marina fixes in `fixes/` (`yas-page-fixes.js`, `yas-fixes.json` with the traced track and pit lane, and `yas-traced-env.json` with the traced run-off, kerbs, barriers and floodlights; the traces themselves are in `qgis-trace-kit/traces/`), and writes the `.glb`, `centerline.json`, `pitlane.json` and `metadata.json` into this folder.

### Colours checked against the 2026 imagery
- Grey run-off is dark asphalt grey (about as dark as the track on the imagery), no longer light grey.
- Grass (traced and untraced) is one deep green.
- Marina water in the terrain texture is dark blue-green, so it no longer looks like the teal Yas run-off.

### Glitch and flicker fixes
- **No z-fighting:** flat layers are stacked in a fixed order with real height gaps: track asphalt and kerbs fixed, painted lines 2.5 cm above the asphalt, then traced run-off, older run-off/grass and the terrain each at least 5 cm under what lies above them. Surfaces closer than 2 cm went from about 9,200 m² to about 430 m² (what is left is kerbs and lines resting on asphalt on purpose).
- **Track edges:** strips between the traced asphalt edge and the run-off that showed bare terrain (saw-tooth wedges, e.g. at the W Hotel) are filled with grey run-off.
- **Turn 1 pit-exit tunnel:** the ground cut for the old, wider trench showed the island's underside (brown holes); it is filled at the surrounding ground height up to the pit-lane trench.
- **Pit box:** one width (13.4 m) all along the garages.
- **Track width from the traces:** where a stretch had no traced edges the width was filled in from the neighbouring corners (up to 20 m on the back straight); it now uses the traced widths (13.0–14.3 m on the straights; the widest points, e.g. 20 m at the Turn 5 hairpin, are traced). The model's asphalt is within 0.3 m of 2 × the stored half width at 95 % of the lap.
- **Turn 1 tunnel:** the tunnel's deck and wall tops sat up to 0.3 m above the run-off and asphalt laid over it and showed through them as light-grey patches; they now stay just under the surface above. The pit lane keeps the user's traced geometry (the Turn 1 loop, the tunnel and the separate lane on the inside up to the merge after Turn 2, as on OpenStreetMap).
- **Old blue shards:** old generated blue run-off that sticks out past a traced blue run-off (within 6 m of it), wide old blue triangles, and old blue inside the Turn 1 apex are removed. The old blue lines painted along the pit lane stay.
- **OpenStreetMap check** (`reference/osm_raceways_2026-12-07.geojson`, © OpenStreetMap contributors, ODbL): the model's track centre line is within 1.1 m (median, 2.9 m max) of the OSM circuit ways, and the pit lane within 1–2 m along the start straight and the pit exit. Inside the Turn 1 tunnel the OSM line runs 3–7 m inside the model's loop; it is also 3–4 m off the user's traced tunnel portals there, so the traced portals are kept.
- **Turn 1 outside run-off:** the polygon traced as grey between the track and the blue run-off outside Turn 1 is blue on the 2026 photos, so it is built as blue run-off. The Turn 1 tunnel roof (the flat tops of the tunnel structure at ground level) is coloured as paving instead of white concrete.
- **Pit-lane tunnel entrance:** the ground filled in beside the pit ramp (where the terrain was cut for the old, wider trench) now reaches the terrain's cut edge and the trench, so the island's brown underside no longer shows around it, and it is toned to the terrain around it. The last old blue sliver over the tunnel entrance is removed.
- **Pit ramp walls:** the walls of the trench down to the pit tunnel are sand-coloured concrete, as on the 2026 photo of the ramp, with a two-rail steel railing (posts about every few metres, rails at 0.55 m and 1.1 m) along the top of each wall where it stands at least 0.9 m above the ground beside it.
