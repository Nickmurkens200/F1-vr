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
  // Track rebuilt to the user's QGIS traces: centre line, half-width profile and edge kerbs (see yas-fixes.json "track").
  function applyTrack(T) {
    const c = D.track; if (!c || !T || T.__yasTrack) return;
    T.p = c.p; T.hw = c.hw; T.W = c.W; T.kerbs = c.kerbs; T.__yasTrack = true;
    if (c.pit) {   // pit lane rebuilt to the traces (replaces the box-section widening estimate)
      T.pit = c.pit; T.pitHW = c.pitHW; T.pitFL = c.pitFL; T.pitTu = c.pitTu;
      T.pitWidthProfile = c.pitHW.map(v => +(2 * v).toFixed(2)); T.pitBoxWidthM = c.pitBoxWidthM; T.pitRoadWidthM = c.pitRoadWidthM;
    }
  }
  let _tracks;
  Object.defineProperty(window, 'TRACKS', {
    configurable: true, enumerable: true,
    get() { return _tracks; },
    set(v) { _tracks = v; try { applyTrack(v && v['ae-2009']); widenPitLane(v && v['ae-2009']); } catch (e) { console.error('[yas] pit lane hook: ' + e.message); } },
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
      if (world.__yasInZone && world.__yasInZone(pos.getX(v), pos.getZ(v))) t = 0;
      if (t > .5) paved++;
      col[v * 3] = a.r + (b.r - a.r) * t; col[v * 3 + 1] = a.g + (b.g - a.g) * t; col[v * 3 + 2] = a.b + (b.b - a.b) * t;
    }
    mesh.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = mesh.material.clone(); m.vertexColors = true; m.color.setRGB(1, 1, 1); m.needsUpdate = true; mesh.material = m;
    report.pavingVertices = paved + ' / ' + pos.count;
  }

  // ---- Traced environment (user's QGIS traces, see yas-traced-env.json): run-off surfaces, off-edge kerbs,
  // barriers, catch fences and floodlight masts replace the generated ones where traced.
  function applyTracedEnv(world, report) {
    const THREE = window.__THREE, E = D.tracedEnv; if (!E) return;
    const P = world.P, hwAt = i => (P.hwArr ? P.hwArr[i] : world.meta.W);
    // 1 m grid of the terrain mesh's real (piecewise-linear) height, so draped surfaces never sink under its coarse triangles
    const tg = (() => {
      const tm = layer(world, 'Terrain_Island'); if (!tm) return null;
      const g = tm.geometry, p = g.attributes.position, ix = g.index;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < p.count; i++) { x0 = Math.min(x0, p.getX(i)); x1 = Math.max(x1, p.getX(i)); z0 = Math.min(z0, p.getZ(i)); z1 = Math.max(z1, p.getZ(i)); }
      const nx = Math.ceil(x1 - x0) + 2, nz = Math.ceil(z1 - z0) + 2, h = new Float32Array(nx * nz).fill(-1e9);
      const tri = ix ? ix.count / 3 : p.count / 3;
      for (let t = 0; t < tri; t++) {
        const a = ix ? ix.getX(3 * t) : 3 * t, b = ix ? ix.getX(3 * t + 1) : 3 * t + 1, c = ix ? ix.getX(3 * t + 2) : 3 * t + 2;
        const ax = p.getX(a), ay = p.getY(a), az = p.getZ(a), bx = p.getX(b), by = p.getY(b), bz = p.getZ(b), cx = p.getX(c), cy = p.getY(c), cz = p.getZ(c);
        const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(den) < 1e-9) continue;
        for (let gx = Math.floor(Math.min(ax, bx, cx) - x0); gx <= Math.ceil(Math.max(ax, bx, cx) - x0); gx++)
          for (let gz = Math.floor(Math.min(az, bz, cz) - z0); gz <= Math.ceil(Math.max(az, bz, cz) - z0); gz++) {
            const x = gx + x0, z = gz + z0;
            const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den, l3 = 1 - l1 - l2;
            if (l1 < -.02 || l2 < -.02 || l3 < -.02) continue;
            const y = l1 * ay + l2 * by + l3 * cy, k = gz * nx + gx; if (y > h[k]) h[k] = y;
          }
      }
      return (x, z) => { const gx = x - x0, gz = z - z0, i = Math.floor(gx), j = Math.floor(gz); let m = -1e9; for (let a = 0; a <= 1; a++) for (let b = 0; b <= 1; b++) { const v = h[Math.min(nz - 1, Math.max(0, j + b)) * nx + Math.min(nx - 1, Math.max(0, i + a))]; if (v > m) m = v; } return m; };
    })();
    const baseY = (x, z) => Math.max(world.ySurf(x, z), tg ? tg(x, z) + .02 : -1e9);
    // point-in-polygon against the traced zones (bbox prefilter)
    const zones = E.zones.map(r => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { r, x0, x1, z0, z1 }; });
    const inRing = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, zi] = r[i], [xj, zj] = r[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
    const inZone = (x, z) => zones.some(q => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && inRing(q.r, x, z));
    world.__yasInZone = inZone;   // colourPaving leaves traced surfaces their traced colour
    const onTrack = (x, z, pad) => { const [d, i] = world.nearest(x, z, 40); return i >= 0 && d < hwAt(i) + pad; };
    // distance to traced barrier lines (10 m buckets)
    const bk = new Map(), key = (x, z) => Math.floor(x / 10) + ',' + Math.floor(z / 10);
    for (const L of E.barlines) for (let i = 0; i + 1 < L.length; i++) { const [ax, az] = L[i], [bx, bz] = L[i + 1]; const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 5)); for (let k = 0; k <= n; k++) { const kk = key(ax + (bx - ax) * k / n, az + (bz - az) * k / n); if (!bk.has(kk)) bk.set(kk, []); bk.get(kk).push([ax, az, bx, bz]); } }
    const barDist = (x, z) => { let best = Infinity; const cx = Math.floor(x / 10), cz = Math.floor(z / 10); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [ax, az, bx, bz] of bk.get((cx + a) + ',' + (cz + b)) || []) { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / l2; t = Math.max(0, Math.min(1, t)); best = Math.min(best, Math.hypot(ax + t * dx - x, az + t * dz - z)); } return best; };

    // rebuild a layer: keep old triangles where keep(cx, cz), then append new ones ([x, z, h] per vertex, optional per-vertex grey shade)
    function rebuild(name, keep, add, shade, makeMat, flatUp = /^Env_/.test(name), edgeKeep = false, dropTri = null) {
      let mesh = layer(world, name);
      if (!mesh) { if (!add || !add.length) return; mesh = new THREE.Mesh(new THREE.BufferGeometry(), makeMat()); mesh.name = name; mesh.receiveShadow = true; world.group.add(mesh); }
      let g = mesh.geometry; if (g.index) g = g.toNonIndexed();
      const hasUV = !!g.attributes.uv || !mesh.geometry.attributes.position, wantCol = !!g.attributes.color || !!shade;
      const pos = [], nrm = [], uv = [], col = [];
      const gp = g.attributes.position, gn = g.attributes.normal, gu = g.attributes.uv, gc = g.attributes.color;
      let kept = 0, dropped = 0;
      if (gp) for (let t = 0; t < gp.count; t += 3) {
        const cx = (gp.getX(t) + gp.getX(t + 1) + gp.getX(t + 2)) / 3, cz = (gp.getZ(t) + gp.getZ(t + 1) + gp.getZ(t + 2)) / 3;
        // edgeKeep: a triangle is dropped only when its centre and all three corners are inside (no saw-tooth gaps at edges)
        if (dropTri && dropTri(gp, t)) { dropped++; continue; }
        if (!keep(cx, cz) && (!edgeKeep || [t, t + 1, t + 2].every(v => !keep(gp.getX(v), gp.getZ(v))))) { dropped++; continue; }
        kept++;
        for (let v = t; v < t + 3; v++) {
          pos.push(gp.getX(v), gp.getY(v), gp.getZ(v));
          nrm.push(gn ? gn.getX(v) : 0, gn ? gn.getY(v) : 1, gn ? gn.getZ(v) : 0);
          if (hasUV) uv.push(gu ? gu.getX(v) : 0, gu ? gu.getY(v) : 0);
          if (wantCol) col.push(gc ? gc.getX(v) : 1, gc ? gc.getY(v) : 1, gc ? gc.getZ(v) : 1);
        }
      }
      let added = 0;
      if (add) for (let k = 0; k < add.length; k += 9) {
        const v = [0, 1, 2].map(q => { const x = add[k + q * 3], z = add[k + q * 3 + 1], h = add[k + q * 3 + 2]; return [x, baseY(x, z) + h + .015, z]; });
        const ux = v[1][0] - v[0][0], uy = v[1][1] - v[0][1], uz = v[1][2] - v[0][2], wx = v[2][0] - v[0][0], wy = v[2][1] - v[0][1], wz = v[2][2] - v[0][2];
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        let order = [0, 1, 2]; if (ny < -.2) { order = [0, 2, 1]; nx = -nx; ny = -ny; nz = -nz; }   // surfaces face up
        if (flatUp && ny > .5) { nx = 0; ny = 1; nz = 0; }   // painted surfaces shade evenly instead of showing every terrain facet
        for (const q of order) { pos.push(...v[q]); nrm.push(nx, ny, nz); if (hasUV) uv.push(v[q][0] / 4, v[q][2] / 4); if (wantCol) { const s = shade ? shade[k / 3 + q] : 1; col.push(s, s, s); } }
        added++;
      }
      if (!pos.length) {   // an empty layer still needs one (zero-area, buried) triangle to be written to the GLB
        for (let q = 0; q < 3; q++) { pos.push(0, -30, 0); nrm.push(0, 1, 0); if (hasUV) uv.push(0, 0); if (wantCol) col.push(1, 1, 1); }
      }
      const ng = new THREE.BufferGeometry();
      ng.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ng.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      if (hasUV) ng.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      if (wantCol) { ng.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); if (!mesh.material.vertexColors) { mesh.material = mesh.material.clone(); mesh.material.vertexColors = true; mesh.material.needsUpdate = true; } }
      mesh.geometry = ng;
      report.tracedEnv[name] = { kept, dropped, added };
      (world.__yasTracedFrom = world.__yasTracedFrom || {})[name] = kept * 3;   // vertices from here on are traced
    }
    report.tracedEnv = {};
    const std = (hex, o = {}) => () => new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: .9 }, o));
    // run-off & ground surfaces: drop old triangles inside traced zones or on the asphalt
    const S = E.surfaces;
    const keepSurf = (x, z) => !inZone(x, z) && !onTrack(x, z, .3);
    // old generated blue next to a traced blue run-off is a shard sticking out past the traced edge: it goes
    // (the old blue lines along the pit exit lie well away from the traced run-offs and stay)
    const zk = new Map(), zkey = (x, z) => Math.floor(x / 10) + ',' + Math.floor(z / 10);
    E.zones.forEach(r => { for (let i = 0; i < r.length; i++) { const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length]; const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 5));
      for (let k = 0; k <= n; k++) { const kk = zkey(ax + (bx - ax) * k / n, az + (bz - az) * k / n); if (!zk.has(kk)) zk.set(kk, []); zk.get(kk).push([ax, az, bx, bz]); } } });
    const zoneDist = (x, z) => { let best = Infinity; const cx = Math.floor(x / 10), cz = Math.floor(z / 10); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [ax, az, bx, bz] of zk.get((cx + a) + ',' + (cz + b)) || []) { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / l2; t = Math.max(0, Math.min(1, t)); best = Math.min(best, Math.hypot(ax + t * dx - x, az + t * dz - z)); } return best; };
    // old blue that is kept is painted lines (long thin strips); a wide old blue triangle is a shard (e.g. inside Turn 1)
    const wideTri = (gp, t) => { const P3 = [0, 1, 2].map(q => [gp.getX(t + q), gp.getZ(t + q)]);
      const ar = Math.abs((P3[1][0] - P3[0][0]) * (P3[2][1] - P3[0][1]) - (P3[1][1] - P3[0][1]) * (P3[2][0] - P3[0][0]));
      const L = Math.max(...[0, 1, 2].map(q => Math.hypot(P3[(q + 1) % 3][0] - P3[q][0], P3[(q + 1) % 3][1] - P3[q][1])));
      return L > 0 && ar / L > 1.5; };   // height on the longest side over 1.5 m
    // inside the Turn 1 apex (track points 120-170) the satellite shows grass and concrete: old blue there goes unless it is
    // a line right beside the pit lane
    const pitV = []; { const pm = layer(world, 'PitLane_Asphalt'), pp = pm && pm.geometry.attributes.position; if (pp) for (let v = 0; v < pp.count; v += 3) pitV.push(pp.getX(v), pp.getZ(v)); }
    const nearPit = (x, z, r) => { for (let q = 0; q < pitV.length; q += 2) if (Math.abs(pitV[q] - x) < r && Math.abs(pitV[q + 1] - z) < r && Math.hypot(pitV[q] - x, pitV[q + 1] - z) < r) return true; return false; };
    const t1Apex = (x, z) => { const [d, i] = world.nearest(x, z, 40); return i >= 120 && i <= 170 && d < 25 && !nearPit(x, z, 5); };
    // and none over the pit-lane tunnel entrance (traced portals, page frame)
    const nearEntry = (x, z) => Math.hypot(x - 263.6, z + 90.7) < 14;
    const keepOld = { Env_YasBlueRunoff: (x, z) => keepSurf(x, z) && zoneDist(x, z) > 6 && !t1Apex(x, z) && !nearEntry(x, z) };
    // outside Turn 1 (track points 95-200) the 2026 photos show the blue run-off reaching the track edge: the old grey
    // between the track and the traced blue becomes blue (draped on the ground like the traced surfaces)
    let t1Out = 0; for (const r of E.zones) for (const [x, z] of r) { const [d, i] = world.nearest(x, z, 60); if (i >= 120 && i <= 170 && d > hwAt(i) + 2) t1Out += Math.sign((x - P.x[i]) * P.nx[i] + (z - P.z[i]) * P.nz[i]); }
    t1Out = Math.sign(t1Out);
    const outsideT1 = (x, z) => { if (!t1Out || inZone(x, z)) return false; const [, i] = world.nearest(x, z, 60); if (i < 95 || i > 200) return false;
      const sl = (x - P.x[i]) * P.nx[i] + (z - P.z[i]) * P.nz[i]; return Math.sign(sl) === t1Out && Math.abs(sl) < hwAt(i) + 35 && !nearPit(x, z, 3); };
    keepOld.Env_GreyRunoff = (x, z) => keepSurf(x, z) && !outsideT1(x, z);
    const toBlue = [], toBlueShade = [];
    { const gmesh = layer(world, 'Env_GreyRunoff'); let g = gmesh && gmesh.geometry; if (g && g.index) g = g.toNonIndexed(); const gp = g && g.attributes.position;
      if (gp) for (let t = 0; t < gp.count; t += 3) {
        const cx = (gp.getX(t) + gp.getX(t + 1) + gp.getX(t + 2)) / 3, cz = (gp.getZ(t) + gp.getZ(t + 1) + gp.getZ(t + 2)) / 3;
        if (keepSurf(cx, cz) && outsideT1(cx, cz) && [t, t + 1, t + 2].every(v => !keepOld.Env_GreyRunoff(gp.getX(v), gp.getZ(v))))
          for (let v = t; v < t + 3; v++) { toBlue.push(gp.getX(v), gp.getZ(v), 0); toBlueShade.push(1); }
      } }
    // the traced grey polygon outside Turn 1 (page frame x 232-276, z -174 to -93) is blue on the 2026 photos: its
    // triangles move to the blue run-off
    const t1Grey = zones.find(q => Math.abs(q.x0 - 232.4) < 2 && Math.abs(q.x1 - 276.4) < 2 && Math.abs(q.z0 + 174.5) < 2 && Math.abs(q.z1 + 93.5) < 2);
    if (t1Grey && S.Env_GreyRunoff) {
      const src = S.Env_GreyRunoff.pos, keepG = [];
      for (let k = 0; k < src.length; k += 9) {
        const cx = (src[k] + src[k + 3] + src[k + 6]) / 3, cz = (src[k + 1] + src[k + 4] + src[k + 7]) / 3;
        if (inRing(t1Grey.r, cx, cz)) { for (let q = 0; q < 9; q++) toBlue.push(q % 3 === 2 ? 0 : src[k + q]); toBlueShade.push(1, 1, 1); }
        else for (let q = 0; q < 9; q++) keepG.push(src[k + q]);
      }
      S.Env_GreyRunoff = Object.assign({}, S.Env_GreyRunoff, { pos: keepG });
    }
    report.t1GreyToBlueTriangles = toBlue.length / 9;
    for (const name of ['Env_YasBlueRunoff', 'Env_GreyRunoff', 'Env_Grass', 'Env_AltTrackAsphalt', 'Env_PitEntrySandGore']) {
      let add = S[name] && S[name].pos, shade = S[name] && name === 'Env_YasBlueRunoff' ? S[name].col : null;
      if (name === 'Env_YasBlueRunoff' && toBlue.length) { add = (add || []).concat(toBlue); shade = (shade || new Array((add.length - toBlue.length) / 3).fill(1)).concat(toBlueShade); }
      rebuild(name, keepOld[name] || keepSurf, add, shade, undefined, true, true, name === 'Env_YasBlueRunoff' ? wideTri : null);
    }
    rebuild('Env_SandPaving', () => false, S.Env_SandPaving && S.Env_SandPaving.pos, null, std('#d9c49c'));
    rebuild('Env_Gravel', () => false, S.Env_Gravel && S.Env_Gravel.pos, null, std('#c8ad7f', { roughness: 1 }));
    // kerbs away from the track edge (the page builds the edge kerbs): old generated ones are replaced entirely
    const K = E.kerbs;
    rebuild('Env_Kerbs_Red', () => false, K.Env_Kerbs_Red); rebuild('Env_Kerbs_White', () => false, K.Env_Kerbs_White);
    rebuild('Env_Kerbs_Green', () => false, K.Env_Kerbs_Green);
    rebuild('Env_Kerbs_Orange', () => false, K.Env_Kerbs_Orange, null, std('#f08a24', { roughness: .7 }));
    // barriers: traced walls and Tecpro replace the generated ones; generated Armco (none traced) is kept only away from traced barriers, zones and the track
    const Wl = E.walls;
    // catch fences stand on a 1 m concrete footing wall (the traces mark the fences free-standing, with no wall traced under them)
    const BASE_H = 1.0, BASE_T = .3, footing = [];
    for (const F of E.fences) {
      const p = F.pts;
      for (let i = 0; i + 1 < p.length; i++) {
        const [ax, az] = p[i], [bx, bz] = p[i + 1], L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L * BASE_T / 2, nz = (bx - ax) / L * BASE_T / 2;
        const A = [ax + nx, az + nz], B = [bx + nx, bz + nz], C = [bx - nx, bz - nz], Dd = [ax - nx, az - nz];
        for (const [u, w] of [[A, B], [C, Dd]]) footing.push(u[0], u[1], -.2, w[0], w[1], -.2, w[0], w[1], BASE_H, u[0], u[1], -.2, w[0], w[1], BASE_H, u[0], u[1], BASE_H);
        footing.push(A[0], A[1], BASE_H, B[0], B[1], BASE_H, C[0], C[1], BASE_H, A[0], A[1], BASE_H, C[0], C[1], BASE_H, Dd[0], Dd[1], BASE_H);
      }
    }
    for (const name of ['Barriers_Concrete', 'Barriers_RedTecpro', 'Barriers_WhiteTecpro']) rebuild(name, () => false, (Wl[name] || []).concat(name === 'Barriers_Concrete' ? footing : []));
    // no Armco was traced: the user's traces show every barrier, so the old generated Armco (strips a few metres off the
    // traced walls) is removed; the layer is kept (empty) so the layer list stays the same
    rebuild('Barriers_Armco', () => false, []);
    // catch fences: posts every 4 m (own layer) + translucent mesh panels (Barriers_CatchFencing)
    const panel = [], posts = [];
    const boxAt = (arr, x, z, hw, h) => { const c = [[x - hw, z - hw], [x + hw, z - hw], [x + hw, z + hw], [x - hw, z + hw]]; for (let i = 0; i < 4; i++) { const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4]; arr.push(ax, az, 0, bx, bz, 0, bx, bz, h, ax, az, 0, bx, bz, h, ax, az, h); } arr.push(c[0][0], c[0][1], h, c[1][0], c[1][1], h, c[2][0], c[2][1], h, c[0][0], c[0][1], h, c[2][0], c[2][1], h, c[3][0], c[3][1], h); };
    for (const F of E.fences) {
      const p = F.pts, h = F.h; let acc = 0;
      for (let i = 0; i + 1 < p.length; i++) {
        const [ax, az] = p[i], [bx, bz] = p[i + 1], L = Math.hypot(bx - ax, bz - az);
        panel.push(ax, az, BASE_H, bx, bz, BASE_H, bx, bz, h, ax, az, BASE_H, bx, bz, h, ax, az, h);
        for (let s = (4 - acc % 4) % 4; s <= L; s += 4) boxAt(posts, ax + (bx - ax) * s / L, az + (bz - az) * s / L, .06, h + .05);
        acc += L;
      }
      boxAt(posts, p[p.length - 1][0], p[p.length - 1][1], .06, h + .05);
    }
    rebuild('Barriers_CatchFencing', () => false, panel);
    rebuild('Barriers_FencePosts', () => false, posts, null, std('#3b4048', { metalness: .6, roughness: .45 }));
    // wire mesh seen from a distance: dark grey, mostly see-through
    const fm = layer(world, 'Barriers_CatchFencing'); if (fm) { fm.material = new THREE.MeshStandardMaterial({ name: 'CatchFenceMesh', color: '#3c4148', metalness: .5, roughness: .5, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide }); }
    // floodlight masts at the traced positions, heads facing the track
    if (E.masts && E.masts.length) {
      const poles = [], heads = [];
      for (const [x, z, yaw, h] of E.masts) {
        const y0 = baseY(x, z) - .3;
        const pg = new THREE.CylinderGeometry(.22, .38, h + .3, 10).translate(0, (h + .3) / 2, 0); pg.rotateY(yaw); pg.translate(x, y0, z); poles.push(pg.toNonIndexed());
        const hg = new THREE.BoxGeometry(3.2, 1.3, .7); hg.rotateX(-.35); hg.translate(0, h + .4, .55); hg.rotateY(yaw); hg.translate(x, y0, z); heads.push(hg.toNonIndexed());
      }
      for (const [name, arr] of [['Floodlights_Poles', poles], ['Floodlights_Heads', heads]]) {
        const m = layer(world, name); if (!m) continue;
        const g = window.__mergeGeometries(arr.map(q => { const r = new THREE.BufferGeometry(); r.setAttribute('position', q.attributes.position); r.setAttribute('normal', q.attributes.normal); if (m.geometry.attributes.uv) r.setAttribute('uv', q.attributes.uv); return r; }));
        // the generated floodlights are an InstancedMesh: swap in a plain mesh with the same name and material
        const nm = new THREE.Mesh(g, m.material); nm.name = name; nm.castShadow = m.castShadow; nm.receiveShadow = m.receiveShadow;
        const parent = m.parent, idx = parent.children.indexOf(m); parent.children[idx] = nm; nm.parent = parent; m.parent = null;
        report.tracedEnv[name] = { masts: E.masts.length };
      }
    }
  }

  // ---- Terrain texture colours (colour only): the marina water was the same teal as the Yas blue run-off and the
  // untraced grass a paler green than the traced grass; the 2026 imagery shows dark water and one deep green.
  function recolourTerrain(world, report) {
    const THREE = window.__THREE, cfg = D.terrainColours; if (!cfg) return;
    const mesh = layer(world, 'Terrain_Island'); if (!mesh || !mesh.material.map || !mesh.material.map.image) return;
    const old = mesh.material.map, img = old.image, w = img.width, h = img.height;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0); const id = cx.getImageData(0, 0, w, h), p = id.data;
    const hex8 = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));   // sRGB bytes, as stored in the texture
    const W8 = hex8(cfg.water), G8 = hex8(cfg.grass);
    // reference colours of the generated texture
    const WREF = [40, 120, 136], GREF = [136, 168, 72];
    let nw = 0, ng = 0;
    for (let i = 0; i < p.length; i += 4) {
      const r = p[i], g = p[i + 1], b = p[i + 2];
      if (b > r + 50 && g > r + 40 && Math.abs(g - b) < 45) {   // teal water
        for (let k = 0; k < 3; k++) p[i + k] = Math.max(0, Math.min(255, W8[k] * p[i + k] / WREF[k]));
        nw++;
      } else if (g > r + 15 && g > b + 40) {   // grass
        for (let k = 0; k < 3; k++) p[i + k] = Math.max(0, Math.min(255, G8[k] * p[i + k] / GREF[k]));
        ng++;
      }
    }
    cx.putImageData(id, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    for (const k of ['flipY', 'wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy', 'colorSpace', 'generateMipmaps']) t[k] = old[k];
    t.repeat.copy(old.repeat); t.offset.copy(old.offset); t.name = old.name; t.needsUpdate = true;
    mesh.material = mesh.material.clone(); mesh.material.map = t; mesh.material.needsUpdate = true;
    report.terrainRecolour = { water: nw, grass: ng };
  }

  // ---- Anti-flicker: flat surfaces that overlap within a few centimetres z-fight (shimmer) at a distance.
  // Layers are stacked in a fixed order with real gaps: track asphalt and all kerbs fixed; lines lifted 2.5 cm; pit asphalt kept
  // under the main track where they merge; then traced surfaces, old surfaces and finally the terrain are each pushed
  // just under everything above them (only where they lie within 35 cm, so buried or raised parts are left alone).
  function deFight(world, report) {
    const THREE = window.__THREE;
    const R = .5, GAP = .05, WIN = .35;
    const terr = layer(world, 'Terrain_Island'); if (!terr) return;
    terr.geometry.computeBoundingBox(); const bb = terr.geometry.boundingBox;
    const x0 = bb.min.x - 20, z0 = bb.min.z - 20, NX = Math.ceil((bb.max.x - x0 + 20) / R), NZ = Math.ceil((bb.max.z - z0 + 20) / R);
    // surfaces placed so far: up to K heights per cell (a buried old layer must not hide the visible one just above)
    const K = 3, comp = new Float32Array(NX * NZ * K).fill(NaN);
    const addComp = (k, y) => { const o = k * K; let lo = -1, lov = Infinity;
      for (let q = 0; q < K; q++) { const h = comp[o + q]; if (h !== h) { comp[o + q] = y; return; } if (Math.abs(h - y) < .01) { if (y < h) comp[o + q] = y; return; } if (h < lov) { lov = h; lo = q; } }
      if (y > lov) comp[o + lo] = y; };
    const eachComp = (k, f) => { const o = k * K; for (let q = 0; q < K; q++) { const h = comp[o + q]; if (h === h) f(h); } };
    const tris = (g, from = 0, to) => { const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, out = []; for (let t = 0; t < n; t += 3) { const a = ix ? ix.getX(t) : t; if (a < from || (to !== undefined && a >= to)) continue; out.push(ix ? [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)] : [t, t + 1, t + 2]); } return out; };
    function raster(g, list, into, mode) {   // mode 'min' (composite) or 'max'
      const p = g.attributes.position;
      for (const [a, b, c] of list) {
        const ax = p.getX(a), ay = p.getY(a), az = p.getZ(a), bx = p.getX(b), by = p.getY(b), bz = p.getZ(b), cx = p.getX(c), cy = p.getY(c), cz = p.getZ(c);
        const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        if (Math.abs(ny) < .5 * Math.hypot(nx, ny, nz)) continue;   // walls etc.
        const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) continue;
        const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / R - .5)), i1 = Math.min(NX - 1, Math.floor((Math.max(ax, bx, cx) - x0) / R - .5));
        const j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / R - .5)), j1 = Math.min(NZ - 1, Math.floor((Math.max(az, bz, cz) - z0) / R - .5));
        for (let j = j0; j <= j1; j++) { const gz = z0 + (j + .5) * R; for (let i = i0; i <= i1; i++) { const gx = x0 + (i + .5) * R;
          const l1 = ((bz - cz) * (gx - cx) + (cx - bx) * (gz - cz)) / d, l2 = ((cz - az) * (gx - cx) + (ax - cx) * (gz - cz)) / d, l3 = 1 - l1 - l2;
          if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
          const y = l1 * ay + l2 * by + l3 * cy, k = j * NX + i;
          if (mode === 'min') addComp(k, y); else if (!(y <= into[k])) into[k] = y;
        } }
      }
    }
    const cellsNear = (x, z, f) => { const ci = Math.floor((x - x0) / R), cj = Math.floor((z - z0) / R); for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) if (i >= 0 && j >= 0 && i < NX && j < NZ) f(j * NX + i); };
    // push the triangles of g (vertices [from, to)) below the composite: each triangle is lowered by the most any of its
    // cells needs (linear, so its whole interior clears), and corners shared by several triangles take the largest drop
    function pushDown(g, from, to, gap) {
      const p = g.attributes.position, list = tris(g, from, to), key = v => Math.round(p.getX(v) * 200) + ',' + Math.round(p.getZ(v) * 200) + ',' + v % 1;
      const n = to === undefined ? p.count : to, total = new Map();
      // welded corners: vertices at the same x/z (and same starting height) move together
      const kz = v => Math.round(p.getX(v) * 200) + ',' + Math.round(p.getY(v) * 200) + ',' + Math.round(p.getZ(v) * 200);
      const groups = new Map(); for (let v = from; v < n; v++) { const k = kz(v); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(v); }
      const gid = new Int32Array(p.count).fill(-1); let G = 0; for (const vs of groups.values()) { for (const v of vs) gid[v] = G; G++; }
      let moved = new Set();
      for (let pass = 0; pass < 6; pass++) {
        const drop = new Float32Array(G);
        for (const [a, b, c] of list) {
          const ax = p.getX(a), ay = p.getY(a), az = p.getZ(a), bx = p.getX(b), by = p.getY(b), bz = p.getZ(b), cx = p.getX(c), cy = p.getY(c), cz = p.getZ(c);
          const cand = [];   // [height of surface above, height of this triangle there]
          cellsNear(ax, az, k => eachComp(k, h => cand.push(h, ay))); cellsNear(bx, bz, k => eachComp(k, h => cand.push(h, by))); cellsNear(cx, cz, k => eachComp(k, h => cand.push(h, cy)));
          const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
          if (Math.abs(d) > 1e-9) {
            const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / R - .5)), i1 = Math.min(NX - 1, Math.floor((Math.max(ax, bx, cx) - x0) / R - .5));
            const j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / R - .5)), j1 = Math.min(NZ - 1, Math.floor((Math.max(az, bz, cz) - z0) / R - .5));
            for (let j = j0; j <= j1; j++) { const gz = z0 + (j + .5) * R; for (let i = i0; i <= i1; i++) { const gx = x0 + (i + .5) * R;
              const l1 = ((bz - cz) * (gx - cx) + (cx - bx) * (gz - cz)) / d, l2 = ((cz - az) * (gx - cx) + (ax - cx) * (gz - cz)) / d, l3 = 1 - l1 - l2;
              if (l1 < -.05 || l2 < -.05 || l3 < -.05) continue;
              const y = l1 * ay + l2 * by + l3 * cy; eachComp(j * NX + i, h => cand.push(h, y));
            } }
          }
          // smallest drop that clears every surface it would otherwise end up within `gap` of (chains through buried ones)
          let need = 0, again = true;
          while (again) { again = false; for (let q = 0; q < cand.length; q += 2) { const h = cand[q], y = cand[q + 1] - need; if (h > y - gap && h < y + WIN + need) { const nn = need + (y - (h - gap)); if (nn > need + 1e-5) { need = nn; again = true; } } } if (need > 1) break; }
          if (need > 1) continue;   // deeply stacked: leave alone
          if (need > 0) for (const v of [a, b, c]) if (gid[v] >= 0 && drop[gid[v]] < need) drop[gid[v]] = need;
        }
        let any = false;
        for (let v = from; v < n; v++) { const dd = drop[gid[v]]; if (dd > 0) { p.setY(v, p.getY(v) - dd); moved.add(v); any = true; } }
        if (!any) break;
      }
      p.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); return moved.size;
    }
    // lift decals above a surface raster
    function liftAbove(g, ras, gap) {
      const p = g.attributes.position; let moved = 0;
      for (let v = 0; v < p.count; v++) { const x = p.getX(v), y = p.getY(v), z = p.getZ(v); let top = -Infinity;
        cellsNear(x, z, k => { const h = ras[k]; if (h > y - WIN && h < y + gap && h > top) top = h; });
        if (top + gap > y) { p.setY(v, top + gap); moved++; } }
      p.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); return moved;
    }
    const out = report.antiFlicker = {};
    const geo = name => { const m = layer(world, name); return m && m.geometry.attributes.position ? m.geometry : null; };
    // 1. track: main asphalt fixed, decals lifted
    const main = geo('MainTrack_Asphalt'), pitA = geo('PitLane_Asphalt');
    const asph = new Float32Array(NX * NZ).fill(-Infinity);
    if (main) { raster(main, tris(main), comp, 'min'); raster(main, tris(main), asph, 'max'); }
    if (pitA) out.PitLane_Asphalt = pushDown(pitA, 0, undefined, .05);
    if (pitA) raster(pitA, tris(pitA), asph, 'max');
    for (const n of ['MainTrack_WhiteLines', 'PitLane_WhiteLines', 'StartFinish_Line', 'StartGrid_Boxes']) { const g = geo(n); if (g) out[n] = liftAbove(g, asph, .025); }
    for (const n of ['PitLane_Asphalt', 'MainTrack_WhiteLines', 'PitLane_WhiteLines', 'StartFinish_Line', 'StartGrid_Boxes', 'MainTrack_Kerbs', 'PitLane_Kerbs', 'Env_Kerbs_Orange', 'Env_Kerbs_Green', 'Env_Kerbs_White', 'Env_Kerbs_Red']) { const g = geo(n); if (g) raster(g, tris(g), comp, 'min'); }
    // 1b. shoulders: the asphalt was rebuilt to the traced edges, so in places a strip between the new edge and the old
    // surfaces is covered by nothing but the terrain texture (saw-tooth wedges). Fill such strips (up to 4 m) with grey run-off.
    const gm = layer(world, 'Env_GreyRunoff'), P = world.P;
    if (gm && P && P.hwArr) {
      const cover = new Float32Array(NX * NZ).fill(-Infinity), ter = new Float32Array(NX * NZ).fill(-Infinity);
      for (const m of world.group.children) if (m.isMesh && /^(Env_|MainTrack_|PitLane_(Asphalt|Kerbs|WhiteLines)|StartFinish|StartGrid)/.test(m.name) && m.geometry.attributes.position) raster(m.geometry, tris(m.geometry), cover, 'max');
      raster(terr.geometry, tris(terr.geometry), ter, 'max');
      const cell = (x, z) => { const i = Math.floor((x - x0) / R), j = Math.floor((z - z0) / R); return i >= 0 && j >= 0 && i < NX && j < NZ ? j * NX + i : -1; };
      const tri = [], STEP = .5, ROWS = 8;
      const cfg = D.pavingColours, rc = new THREE.Color(cfg ? cfg.runoff : '#62656a');
      for (const sg of [1, -1]) {
        for (let i = 0; i + 1 < P.n; i++) {
          const pt = q => { const k = i + q, hw = P.hwArr[k]; return [P.x[k], P.z[k], P.nx[k] * sg, P.nz[k] * sg, hw]; };
          const A = pt(0), B = pt(1);
          if (Math.hypot(B[0] - A[0], B[1] - A[1]) > 6) continue;
          // edge height from the asphalt just inside the edge
          const yIn = q => { const [x, z, nx, nz, hw] = q, k = cell(x + nx * (hw - .6), z + nz * (hw - .6)); return k >= 0 && asph[k] > -Infinity ? asph[k] : NaN; };
          const ya = yIn(A), yb = yIn(B); if (!(ya === ya) || !(yb === yb)) continue;
          let rows = 0, hit = false;
          for (let r = 0; r < ROWS; r++) {
            const off = (r + .5) * STEP, cx = (A[0] + B[0]) / 2 + (A[2] + B[2]) / 2 * ((A[4] + B[4]) / 2 + off), cz = (A[1] + B[1]) / 2 + (A[3] + B[3]) / 2 * ((A[4] + B[4]) / 2 + off), k = cell(cx, cz);
            if (k < 0 || cover[k] > ter[k] - WIN) { hit = k >= 0; break; }  // reached another surface (one buried deep under the terrain does not count)
            if (!(ter[k] > (ya + yb) / 2 - .3)) break;                       // ground falls away: no floating shelf
            rows = r + 1;
          }
          if (!rows) continue;
          if (hit) rows += 2;   // overlap 1 m onto the surface reached, so its ragged edge leaves no slivers (it is pushed under the fill)
          const at = (q, y, o) => [q[0] + q[2] * (q[4] + o), y - .03 - .02 * Math.max(0, o), q[1] + q[3] * (q[4] + o)];
          const o0 = -.3, o1 = rows * STEP;
          const a0 = at(A, ya, o0), b0 = at(B, yb, o0), a1 = at(A, ya, o1), b1 = at(B, yb, o1);
          for (const [u, v, w] of [[a0, b0, b1], [a0, b1, a1]]) {   // wind every triangle to face up (single-sided material)
            const ny = (v[2] - u[2]) * (w[0] - u[0]) - (v[0] - u[0]) * (w[2] - u[2]);
            if (ny >= 0) tri.push(u, v, w); else tri.push(u, w, v);
          }
        }
      }
      out.shoulderFillTriangles = tri.length / 3;
      // terrain holes: the terrain was cut for the old (wider) pit-exit trench; enclosed holes with no surface at all
      // (the island underside showed through) get ground at the height of the terrain around them, clear of the pit lane
      const pitR = new Float32Array(NX * NZ).fill(-Infinity); if (pitA) raster(pitA, tris(pitA), pitR, 'max');
      const pave = new THREE.Color(cfg ? cfg.paving : '#d6cbb3').multiplyScalar(.72), holeStart = tri.length;   // toned to the terrain texture around it (lit flat, it read 17 % brighter)
      const hasT = k => ter[k] > -Infinity, free = k => !hasT(k) && !(cover[k] > -Infinity);
      const REACH = 16, holeY = new Float32Array(NX * NZ).fill(NaN);
      for (let j = REACH; j < NZ - REACH; j++) for (let i = REACH; i < NX - REACH; i++) {
        const k = j * NX + i; if (!free(k)) continue;
        let nearPit = false; for (let b = -1; b <= 1 && !nearPit; b++) for (let a = -1; a <= 1; a++) if (pitR[(j + b) * NX + i + a] > -Infinity) { nearPit = true; break; }
        if (nearPit) continue;
        // enclosed: terrain on both sides along at least one of four axes (long thin holes along the trench count; the island's outer edge does not)
        let ys = 0, yn = 0, enclosed = false;
        for (const [di, dj] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
          const hit = sg => { for (let r = 1; r <= REACH; r++) { const kk = (j + dj * r * sg) * NX + i + di * r * sg; if (hasT(kk)) return [ter[kk], r]; if (pitR[kk] > -Infinity) return [-Infinity, r]; } return [NaN, 0]; };   // the pit trench bounds a hole too
          const a = hit(1), b = hit(-1);
          if (a[0] === a[0] && b[0] === b[0] && (a[0] > -Infinity || b[0] > -Infinity)) {
            enclosed = true;   // inverse-distance weights; a pit-trench side gives no ground height
            for (const [h, r] of [a, b]) if (h > -Infinity) { ys += h / r; yn += 1 / r; }
          }
        }
        if (enclosed) holeY[k] = ys / yn;
      }
      // close the saw-tooth rim: grow the fill 1.5 m into cells only partly covered (under the terrain's cut edge, or up to the
      // pit trench), so the island's underside no longer shows between the fill and its neighbours
      for (let pass = 0; pass < 3; pass++) {
        const add = [];
        for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const k = j * NX + i; if (holeY[k] === holeY[k] || pitR[k] > -Infinity) continue;
          let s3 = 0, n3 = 0; for (const kk of [k - 1, k + 1, k - NX, k + NX]) { const y = holeY[kk]; if (y === y) { s3 += y; n3++; } }
          if (n3) add.push(k, s3 / n3); }
        for (let q = 0; q < add.length; q += 2) holeY[add[q]] = add[q + 1];
      }
      // corner heights shared by neighbouring cells (no stair steps): mean of the defined cells around each corner
      const cy = (i, j) => { let s2 = 0, n2 = 0; for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const k = (j + b) * NX + i + a, y = holeY[k]; if (y === y) { s2 += y; n2++; } } return s2 / n2; };
      for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const y = holeY[j * NX + i]; if (!(y === y)) continue;
        const xa = x0 + i * R, xb = xa + R, za = z0 + j * R, zb = za + R;
        const A = [xa, cy(i, j), za], B = [xa, cy(i, j + 1), zb], Cc = [xb, cy(i + 1, j + 1), zb], Dd = [xb, cy(i + 1, j), za];
        tri.push(A, B, Cc, A, Cc, Dd); }
      out.terrainHoleFillTriangles = (tri.length - holeStart) / 3;
      if (tri.length) {
        const g = gm.geometry, at = g.attributes, keys = Object.keys(at), n0 = at.position.count, n1 = n0 + tri.length;
        const ng = new THREE.BufferGeometry();
        for (const key of keys) {
          const src = at[key], isz = src.itemSize, arr = new Float32Array(n1 * isz); arr.set(src.array.subarray(0, n0 * isz));
          for (let v = 0; v < tri.length; v++) { const [x, y, z] = tri[v], o = (n0 + v) * isz;
            if (key === 'position') { arr[o] = x; arr[o + 1] = y; arr[o + 2] = z; }
            else if (key === 'normal') { arr[o] = 0; arr[o + 1] = 1; arr[o + 2] = 0; }
            else if (key === 'uv') { arr[o] = x / 4; arr[o + 1] = z / 4; }
            else if (key === 'color') { const c = v >= holeStart ? pave : rc; arr[o] = c.r; arr[o + 1] = c.g; arr[o + 2] = c.b; if (isz === 4) arr[o + 3] = 1; }
          }
          ng.setAttribute(key, new THREE.BufferAttribute(arr, isz));
        }
        gm.geometry = ng;
      }
    }
    // 2. traced surfaces, then the old ones they replaced, then the terrain
    const order = ['Env_YasBlueRunoff', 'Env_SandPaving', 'Env_Gravel', 'Env_GreyRunoff', 'Env_Grass', 'Env_AltTrackAsphalt', 'Env_PitEntrySandGore'];
    const TF = world.__yasTracedFrom || {};
    const steps = [];
    for (const n of order) steps.push([n, TF[n] || 0, undefined]);           // traced part
    for (const n of order) if (TF[n]) steps.push([n, 0, TF[n]]);           // old part kept outside the traced zones
    steps.push(['Turn1Tunnel', 0, undefined]);
    steps.push(['Terrain_Island', 0, undefined]);
    for (const [n, from, to] of steps) {
      if (n === 'Turn1Tunnel') {
        // the Turn 1 tunnel's deck and wall tops sat up to 0.3 m above the run-off and asphalt laid over it and showed
        // through them: every tunnel vertex near ground level is kept just under the surface above it
        let moved = 0;
        for (const tn of ['Turn1Tunnel_PortalsAndWalls', 'Turn1Tunnel_Interior']) {
          const g = geo(tn); if (!g) continue; const p = g.attributes.position;
          for (let v = 0; v < p.count; v++) { const x = p.getX(v), y = p.getY(v), z = p.getZ(v); if (y < -1.5) continue;
            let S = Infinity; cellsNear(x, z, k => eachComp(k, h => { if (h > y - .8 && h < y + .8 && h < S) S = h; }));
            if (S < Infinity && y > S - .06) { p.setY(v, S - .06); moved++; } }
          p.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere();
        }
        // the tunnel roof is ground on the real circuit, not a white concrete slab: its upward faces near ground level take
        // the paving colour (vertex colour relative to the concrete material), the walls stay concrete
        const tm = layer(world, 'Turn1Tunnel_PortalsAndWalls');
        if (tm && tm.geometry.attributes.position) {
          let g = tm.geometry; if (g.index) { g = g.toNonIndexed(); tm.geometry = g; }
          // 2026 photo of the ramp: smooth sand-coloured concrete walls with steel railings along their tops
          tm.material = tm.material.clone(); tm.material.color.set('#e4cca4');
          const railStart = g.attributes.position.count;
          { const pit = D.track && D.track.pit, wp = g.attributes.position;
            if (pit) {
              const m = pit.length / 2, px = k => pit[2 * k], pz = k => pit[2 * k + 1];
              // wall vertices binned by nearest pit point and side
              const bins = new Map();
              for (let v = 0; v < wp.count; v++) { const x = wp.getX(v), y = wp.getY(v), z = wp.getZ(v); let best = Infinity, bk = -1;
                for (let k = 280; k < Math.min(m, 410); k++) { const d = (px(k) - x) ** 2 + (pz(k) - z) ** 2; if (d < best) { best = d; bk = k; } }
                if (bk < 0 || best > 100) continue;
                const k2 = Math.min(m - 1, bk + 1), k1 = Math.max(0, bk - 1); let tx = px(k2) - px(k1), tz = pz(k2) - pz(k1); const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
                const lat = (x - px(bk)) * tz - (z - pz(bk)) * tx, key = bk + ':' + Math.sign(lat);
                if (!bins.has(key)) bins.set(key, { top: -Infinity, low: Infinity, inner: Infinity, nx: tz * Math.sign(lat), nz: -tx * Math.sign(lat), k: bk });
                const b = bins.get(key); b.top = Math.max(b.top, y); b.low = Math.min(b.low, y); }
                  // inner face at the top: smallest lateral distance among the top vertices of each bin
              for (let v = 0; v < wp.count; v++) { const x = wp.getX(v), y = wp.getY(v), z = wp.getZ(v); let best = Infinity, bk = -1;
                for (let k = 280; k < Math.min(m, 410); k++) { const d = (px(k) - x) ** 2 + (pz(k) - z) ** 2; if (d < best) { best = d; bk = k; } }
                if (bk < 0 || best > 100) continue;
                for (const sg of [1, -1]) { const b = bins.get(bk + ':' + sg); if (!b || y < b.top - .25) continue; const lat = (x - px(bk)) * b.nx + (z - pz(bk)) * b.nz; if (lat > 0 && lat < b.inner) b.inner = lat; } }
              const pos = [], nrm = [];
              const box = (A, B, s) => {   // square bar from A to B
                let dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2]; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
                let ux = -dz, uz = dx, uy = 0; let ul = Math.hypot(ux, uz); if (ul < 1e-6) { ux = 1; uz = 0; ul = 1; } ux /= ul; uz /= ul;
                const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux;
                const c = (P, a, b) => [P[0] + (ux * a + vx * b) * s, P[1] + (uy * a + vy * b) * s, P[2] + (uz * a + vz * b) * s];
                const ring = P => [c(P, -1, -1), c(P, 1, -1), c(P, 1, 1), c(P, -1, 1)], ra = ring(A), rb = ring(B);
                for (let q = 0; q < 4; q++) { const a0 = ra[q], a1 = ra[(q + 1) % 4], b0 = rb[q], b1 = rb[(q + 1) % 4];
                  const mx = (a0[0] + a1[0]) / 2 - A[0], my = (a0[1] + a1[1]) / 2 - A[1], mz = (a0[2] + a1[2]) / 2 - A[2], ml = Math.hypot(mx, my, mz) || 1;
                  for (const P of [a0, a1, b1, a0, b1, b0]) { pos.push(...P); nrm.push(mx / ml, my / ml, mz / ml); } }
              };
              for (const sg of [1, -1]) {
                let prev = null;
                for (let k = 280; k < Math.min(m, 410); k++) {
                  const b = bins.get(k + ':' + sg);
                  if (!b || !(b.inner < 8) || b.top - b.low < .9) { prev = null; continue; }   // only where the wall holds back a drop
                  const off = b.inner + .2, base = [px(k) + b.nx * off, b.top, pz(k) + b.nz * off];
                  box(base, [base[0], base[1] + 1.1, base[2]], .03);   // post
                  if (prev) for (const h of [1.1, .55]) box([prev[0], prev[1] + h, prev[2]], [base[0], base[1] + h, base[2]], .025);   // top and middle rails
                  prev = base;
                }
              }
              if (pos.length) {
                const n0 = wp.count, n1 = n0 + pos.length / 3, ng = new THREE.BufferGeometry();
                for (const key of Object.keys(g.attributes)) { const src = g.attributes[key], isz = src.itemSize, arr = new Float32Array(n1 * isz); arr.set(src.array.subarray(0, n0 * isz));
                  if (key === 'position') arr.set(pos, n0 * 3); else if (key === 'normal') arr.set(nrm, n0 * 3);
                  ng.setAttribute(key, new THREE.BufferAttribute(arr, isz)); }
                g = ng; tm.geometry = g; out.Turn1TunnelRailingTriangles = pos.length / 9;
              }
            } }
          const p = g.attributes.position, col = new Float32Array(p.count * 3).fill(1), mc = tm.material.color, pv = new THREE.Color(D.pavingColours ? D.pavingColours.paving : '#d6cbb3');
          const rr = Math.min(1, pv.r / Math.max(mc.r, 1e-3)), rg = Math.min(1, pv.g / Math.max(mc.g, 1e-3)), rb = Math.min(1, pv.b / Math.max(mc.b, 1e-3));
          let roof = 0;
          for (let t = 0; t + 2 < p.count; t += 3) {
            const ax = p.getX(t), ay = p.getY(t), az = p.getZ(t), ux = p.getX(t + 1) - ax, uy = p.getY(t + 1) - ay, uz = p.getZ(t + 1) - az, wx = p.getX(t + 2) - ax, wy = p.getY(t + 2) - ay, wz = p.getZ(t + 2) - az;
            const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, nl = Math.hypot(nx, ny, nz) || 1;
            if (Math.abs(ny) / nl > .9 && Math.min(ay, ay + uy, ay + wy) > -1.2) { for (let q = 0; q < 3; q++) col.set([rr, rg, rb], (t + q) * 3); roof++; }
          }
          const metal = new THREE.Color('#8d949c');   // railings: brushed steel
          for (let v = railStart; v < p.count; v++) col.set([Math.min(1, metal.r / Math.max(mc.r, 1e-3)), Math.min(1, metal.g / Math.max(mc.g, 1e-3)), Math.min(1, metal.b / Math.max(mc.b, 1e-3))], v * 3);
          g.setAttribute('color', new THREE.BufferAttribute(col, 3));
          tm.material.vertexColors = true; tm.material.needsUpdate = true;
          out.Turn1TunnelRoofTriangles = roof;
        }
        out.Turn1Tunnel = moved; continue;
      }
      const g = geo(n); if (!g) continue;
      if (g.index && (from || to !== undefined)) continue;
      const moved = pushDown(g, from, to, n === 'Terrain_Island' ? .06 : GAP);
      out[n + (to !== undefined ? ' (old)' : '')] = moved;
      if (n !== 'Terrain_Island') raster(g, tris(g, from, to), comp, 'min');
    }
  }

  window.__yasApplyFixes = function (world) {
    const report = {};
    recolourTerrain(world, report);
    applyTracedEnv(world, report);
    colourBuildings(world, report);
    colourPaving(world, report);
    // 3.1 run-off colour: Pantone 321 (colour only; shapes are traced separately)
    // grass a deeper green, as on the 2026 imagery
    if (D.grassColour) { const m = layer(world, 'Env_Grass'); if (m) { m.material = m.material.clone(); m.material.color.set(D.grassColour); report.grassColour = D.grassColour; } }
    if (D.runoffColour) { const m = layer(world, D.runoffColour.layer); if (m) { m.material = m.material.clone(); m.material.color.setRGB(...D.runoffColour.linear); report.runoffColour = D.runoffColour.linear; } }
    deFight(world, report);
    console.log('[yas] fix stage: ' + JSON.stringify(report));
    return report;
  };
})();
