/*
 * Yas Marina 2026 — page-side fix stage.
 * Injected by ../export_yas_marina_glb.js (as a Playwright init script) into web/index.html#abu-dhabi.
 * window.__YAS_DATA holds ./yas-fixes.json. window.__yasApplyFixes(world) runs after buildWorld(),
 * on meshes the exporter has already named by layer (MainTrack_Asphalt, Buildings_Walls, ...).
 * Coordinates here are the web app's frame (the exporter subtracts origin_offset_xz afterwards).
 */
(function () {
  const D = window.__YAS_DATA || {};

  // 1.2: Turn 9 banking entry for web/index.html's BANKING table (patched to spread window.__YAS_BANKING in).
  if (D.banking) window.__YAS_BANKING = D.banking;

  // 5.3 / 1.4: full-width pit lane. Hooks the window.TRACKS assignment so the ae-2009 record is adjusted before
  // buildWorld() reads it: in the box section the pit centre line moves away from the track and the half width
  // grows, so the pit-wall side edge stays where it was and the far edge reaches the garage fronts.
  function widenPitLane(T) {
    const c = D.pitLane; if (!c || !T || !T.pit || T.pitHW) return;
    const pit = T.pit, m = pit.length / 2, tp = T.p, n = tp.length / 2;
    const interp = (tab, k) => { if (k <= tab[0][0]) return tab[0][1]; for (let i = 1; i < tab.length; i++) if (k <= tab[i][0]) { const [a, va] = tab[i - 1], [b, vb] = tab[i]; return va + (vb - va) * (k - a) / (b - a); } return tab[tab.length - 1][1]; };
    const ss = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    const [b0, b1] = c.box, tap = c.taperPts, near = c.nearWallLat, road = c.roadHalfWidth;
    const out = pit.slice(), hw = new Array(m), fl = new Array(m);
    for (let k = 0; k < m; k++) {
      const w = k < b0 ? ss((k - (b0 - tap)) / tap) : k > b1 ? ss(((b1 + tap) - k) / tap) : 1;
      const x = pit[2 * k], z = pit[2 * k + 1];
      const ka = Math.max(0, k - 1), kb = Math.min(m - 1, k + 1);
      let tx = pit[2 * kb] - pit[2 * ka], tz = pit[2 * kb + 1] - pit[2 * ka + 1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const nx = tz, nz = -tx; // same lateral frame as the page's pit builder
      let bi = 0, bd = Infinity; for (let i = 0; i < n; i++) { const d = (tp[2 * i] - x) ** 2 + (tp[2 * i + 1] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
      const away = -Math.sign((tp[2 * bi] - x) * nx + (tp[2 * bi + 1] - z) * nz) || 1;
      const far = road + w * (interp(c.garageLat, k) - road);  // far edge, metres from the original centre (away side)
      const nearE = -road + w * (near + road);                  // pit-wall side edge
      const shift = (far + nearE) / 2;
      hw[k] = +((far - nearE) / 2).toFixed(3);
      out[2 * k] = +(x + nx * away * shift).toFixed(3); out[2 * k + 1] = +(z + nz * away * shift).toFixed(3);
      fl[k] = +(away * (w * (nearE + c.fastLaneM) - shift)).toFixed(3); // fast-lane line, in the page's lateral frame
    }
    T.pit = out; T.pitHW = hw; T.pitFL = fl;
    T.pitWidthProfile = hw.map(v => +(2 * v).toFixed(2));
  }
  let _tracks;
  Object.defineProperty(window, 'TRACKS', {
    configurable: true, enumerable: true,
    get() { return _tracks; },
    set(v) { _tracks = v; try { widenPitLane(v && v['ae-2009']); } catch (e) { console.error('[yas] pit lane hook: ' + e.message); } },
  });

  function layer(world, name) {
    let found = null;
    world.group.traverse(o => { if (o.isMesh && o.name === name) found = o; });
    return found;
  }

  // ---- 6.x Buildings: colour only (geometry untouched). Every triangle is assigned to the building whose
  // footprint contains it, then gets that building's colour for its layer (walls / roofs / trim / glass / garages).
  function colourBuildings(world, report) {
    const THREE = window.__THREE;
    const cfg = D.buildingColours;
    if (!cfg) return;
    const P = world.P;
    const fps = cfg.footprints; // [{id, kind, bbox:[x0,x1,z0,z1]}] in web coords
    const kindOf = id => (fps.find(f => f.id === id) || {}).kind || 'other';
    const lin = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }; // sRGB hex -> linear (glTF COLOR_0 is linear)
    const pal = {};
    for (const k in cfg.palette) { pal[k] = {}; for (const l in cfg.palette[k]) pal[k][l] = lin(cfg.palette[k][l]); }
    const pad = cfg.pad || 3;
    const whichBuilding = (x, z) => {
      let best = null, bestA = Infinity;
      const hits = [];
      for (const f of fps) {
        const [x0, x1, z0, z1] = f.bbox;
        if (x < x0 - pad || x > x1 + pad || z < z0 - pad || z > z1 + pad) continue;
        hits.push(f);
        const a = (x1 - x0) * (z1 - z0);
        if (a < bestA) { bestA = a; best = f; }
      }
      // Main grandstand (north of the start straight) and pit building (south of it) have overlapping boxes:
      // split them by which side of the straight the triangle lies on.
      const ids = hits.map(f => f.id);
      if (cfg.splitByTrackSide) for (const [leftId, rightId] of cfg.splitByTrackSide) {
        if (ids.includes(leftId) && ids.includes(rightId)) {
          const [, i] = world.nearest(x, z, 200);
          if (i >= 0) { const lat = (x - P.x[i]) * P.nx[i] + (z - P.z[i]) * P.nz[i]; return lat > 0 ? leftId : rightId; }
        }
      }
      return best ? best.id : -1;
    };
    const counts = {};
    for (const [layerName, role] of [['Buildings_Walls', 'walls'], ['Buildings_Roofs', 'roofs'], ['Buildings_Trim', 'trim'], ['Buildings_Glass', 'glass'], ['Buildings_Garages', 'garages']]) {
      const mesh = layer(world, layerName); if (!mesh) continue;
      const g = mesh.geometry, pos = g.attributes.position, nrm = g.attributes.normal, nV = pos.count;
      const col = new Float32Array(nV * 3);
      const triCount = g.index ? g.index.count / 3 : nV / 3;
      for (let t = 0; t < triCount; t++) {
        const ia = g.index ? g.index.getX(t * 3) : t * 3, ib = g.index ? g.index.getX(t * 3 + 1) : t * 3 + 1, ic = g.index ? g.index.getX(t * 3 + 2) : t * 3 + 2;
        const cx = (pos.getX(ia) + pos.getX(ib) + pos.getX(ic)) / 3, cz = (pos.getZ(ia) + pos.getZ(ib) + pos.getZ(ic)) / 3;
        const id = whichBuilding(cx, cz), kind = id < 0 ? 'other' : kindOf(id);
        const K = pal[kind] || pal.other;
        let c = K[role] || pal.other[role];
        // walls: horizontal-facing faces get the facade colour, up/down-facing slab edges & soffits the slab colour
        if (role === 'walls' && K.slab) { const ny = Math.abs(nrm ? (nrm.getY(ia) + nrm.getY(ib) + nrm.getY(ic)) / 3 : 0); if (ny > .6) c = K.slab; }
        for (const v of [ia, ib, ic]) { col[v * 3] = c[0]; col[v * 3 + 1] = c[1]; col[v * 3 + 2] = c[2]; }
        counts[kind] = (counts[kind] || 0) + 1;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (role === 'roofs' && D.hotelGridshell) splitHotelShell(world, mesh, kindOf, whichBuilding, report);
      const m = mesh.material.clone();
      m.vertexColors = true; m.color.setRGB(1, 1, 1); m.map = null;
      const mp = (cfg.materials || {})[role];
      if (mp) { if (mp.roughness !== undefined) m.roughness = mp.roughness; if (mp.metalness !== undefined) m.metalness = mp.metalness; }
      m.needsUpdate = true; mesh.material = m;
    }
    report.buildingTriangles = counts;
  }

  // 6.3: move the hotel's roof triangles (the gridshell) out of Buildings_Roofs into their own layer, geometry unchanged.
  function splitHotelShell(world, roofMesh, kindOf, whichBuilding, report) {
    const THREE = window.__THREE, cfg = D.hotelGridshell;
    let g = roofMesh.geometry; if (g.index) g = g.toNonIndexed();
    const names = Object.keys(g.attributes);
    const keep = {}, take = {}; for (const k of names) { keep[k] = []; take[k] = []; }
    const pos = g.attributes.position, nT = pos.count / 3;
    for (let t = 0; t < nT; t++) {
      const cx = (pos.getX(3 * t) + pos.getX(3 * t + 1) + pos.getX(3 * t + 2)) / 3, cz = (pos.getZ(3 * t) + pos.getZ(3 * t + 1) + pos.getZ(3 * t + 2)) / 3;
      const id = whichBuilding(cx, cz), dst = id >= 0 && kindOf(id) === 'hotel' ? take : keep;
      for (const k of names) { const a = g.attributes[k], s = a.itemSize; for (let v = 3 * t; v < 3 * t + 3; v++) for (let c = 0; c < s; c++) dst[k].push(a.array[v * s + c]); }
    }
    const mk = src => { const ng = new THREE.BufferGeometry(); for (const k of names) ng.setAttribute(k, new THREE.Float32BufferAttribute(src[k], g.attributes[k].itemSize)); return ng; };
    roofMesh.geometry = mk(keep);
    const shell = new THREE.Mesh(mk(take), new THREE.MeshStandardMaterial({
      color: cfg.color, transparent: true, opacity: cfg.opacity, depthWrite: false, side: THREE.DoubleSide,
      emissive: cfg.emissive, emissiveIntensity: cfg.emissiveIntensity, roughness: cfg.roughness, metalness: cfg.metalness }));
    shell.geometry.deleteAttribute('color');
    shell.name = cfg.layer; shell.castShadow = false; shell.receiveShadow = true;
    world.group.add(shell);
    report.hotelGridshellTriangles = take.position.length / 9;
  }

  // ---- 6.2 Paddock / hotel podium: the light-grey Env_GreyRunoff slab extends far beyond the run-offs into the paddock
  // and podium. Colour it by distance from the track: run-off grey near the track, paving beyond.
  function colourPaving(world, report) {
    const THREE = window.__THREE, cfg = D.pavingColours; if (!cfg) return;
    const mesh = layer(world, 'Env_GreyRunoff'); if (!mesh) return;
    const a = new THREE.Color(cfg.runoff), b = new THREE.Color(cfg.paving);
    const pos = mesh.geometry.attributes.position, col = new Float32Array(pos.count * 3);
    let paved = 0;
    for (let v = 0; v < pos.count; v++) {
      const [d] = world.nearest(pos.getX(v), pos.getZ(v), 300);
      let t = (d - cfg.runoffMaxM) / cfg.blendM; t = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
      if (t > .5) paved++;
      col[v * 3] = a.r + (b.r - a.r) * t; col[v * 3 + 1] = a.g + (b.g - a.g) * t; col[v * 3 + 2] = a.b + (b.b - a.b) * t;
    }
    mesh.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = mesh.material.clone(); m.vertexColors = true; m.color.setRGB(1, 1, 1); m.needsUpdate = true; mesh.material = m;
    report.pavingVertices = paved + ' / ' + pos.count;
  }

  window.__yasApplyFixes = function (world) {
    const report = {};
    colourBuildings(world, report);
    colourPaving(world, report);
    // 3.1 run-off colour: Pantone 321 (colour only; shapes are traced separately)
    if (D.runoffColour) { const m = layer(world, D.runoffColour.layer); if (m) { m.material = m.material.clone(); m.material.color.setRGB(...D.runoffColour.linear); report.runoffColour = D.runoffColour.linear; } }
    console.log('[yas] fix stage: ' + JSON.stringify(report));
    return report;
  };
})();
