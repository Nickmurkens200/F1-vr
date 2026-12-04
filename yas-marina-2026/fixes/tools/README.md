# Trace conversion scripts

These turn the QGIS traces (`../../qgis-trace-kit/traces/*.gpkg`) into the fix data the exporter uses. Run them in this order with Python 3 (needs fiona, shapely 2.1+, numpy, scipy). They were run from a scratch folder, so check the input and output paths at the top of each script first.

1. `conv.py`: reads the GeoPackage and converts every traced layer to model coordinates (`traces_model.json`), using `../../qgis-trace-kit/kit_transform.json`. It also measures the traced edges against the old centre line (`edge_lat.npy`).
2. `newcl2.py`: fits the new centre line to the midline of the traced asphalt edges and measures the half width at every point (`newcl.npy`, `newhw.npy`).
3. `mkfix_track.py`: writes `track` (centre line, half widths, edge kerbs) into `../yas-fixes.json`, and splits the traced kerbs into edge kerbs and the rest (`kerbs_split.json`).
4. `make_env.py`: builds `../yas-traced-env.json`, holding the run-off surfaces, off-edge kerbs, barriers, catch fences and floodlight masts.
5. `mkpit.py`: rebuilds the pit lane (centre line, widths, fast-lane line and tunnel range) and writes it into `track` in `../yas-fixes.json`. It needs `pit_orig.json`, the original `TRACKS['ae-2009'].pit`, which can be extracted from `../../web/index.html`.

After running them, regenerate the model with `NODE_PATH=$(npm root -g) node ./export_yas_marina_glb.js` from the package root.
