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
    function rebuild(name, keep, add, shade, makeMat, flatUp = /^Env_/.test(name)) {
      let mesh = layer(world, name);
      if (!mesh) { if (!add || !add.length) return; mesh = new THREE.Mesh(new THREE.BufferGeometry(), makeMat()); mesh.name = name; mesh.receiveShadow = true; world.group.add(mesh); }
      let g = mesh.geometry; if (g.index) g = g.toNonIndexed();
      const hasUV = !!g.attributes.uv || !mesh.geometry.attributes.position, wantCol = !!g.attributes.color || !!shade;
      const pos = [], nrm = [], uv = [], col = [];
      const gp = g.attributes.position, gn = g.attributes.normal, gu = g.attributes.uv, gc = g.attributes.color;
      let kept = 0, dropped = 0;
      if (gp) for (let t = 0; t < gp.count; t += 3) {
        const cx = (gp.getX(t) + gp.getX(t + 1) + gp.getX(t + 2)) / 3, cz = (gp.getZ(t) + gp.getZ(t + 1) + gp.getZ(t + 2)) / 3;
        if (!keep(cx, cz)) { dropped++; continue; }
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
      const ng = new THREE.BufferGeometry();
      ng.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ng.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      if (hasUV) ng.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      if (wantCol) { ng.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); if (!mesh.material.vertexColors) { mesh.material = mesh.material.clone(); mesh.material.vertexColors = true; mesh.material.needsUpdate = true; } }
      mesh.geometry = ng;
      report.tracedEnv[name] = { kept, dropped, added };
    }
    report.tracedEnv = {};
    const std = (hex, o = {}) => () => new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: .9 }, o));
    // run-off & ground surfaces: drop old triangles inside traced zones or on the asphalt
    const S = E.surfaces;
    const keepSurf = (x, z) => !inZone(x, z) && !onTrack(x, z, .3);
    for (const name of ['Env_YasBlueRunoff', 'Env_GreyRunoff', 'Env_Grass', 'Env_AltTrackAsphalt', 'Env_PitEntrySandGore'])
      rebuild(name, keepSurf, S[name] && S[name].pos, S[name] && name === 'Env_YasBlueRunoff' ? S[name].col : null);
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
    rebuild('Barriers_Armco', (x, z) => barDist(x, z) > 4 && !inZone(x, z) && !onTrack(x, z, 2), []);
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
    console.log('[yas] fix stage: ' + JSON.stringify(report));
    return report;
  };
})();
