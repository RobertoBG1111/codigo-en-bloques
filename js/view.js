// Escena 3D: recibe una lista de bloques { id, x, y, z, w, h, color, ghost, hot, from, tip } y anima cada uno hacia su sitio.
function makeView(stage, tags, pop, inset, onHover) {
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let gl; try { gl = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return null; }
  stage.prepend(gl.domElement); gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.outputEncoding = THREE.sRGBEncoding;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .1, 400);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc8d4ee, .5));
  const sun = new THREE.DirectionalLight(0xffffff, .62); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 4; scene.add(sun, sun.target);

  // cubo de bordes redondeados cuya altura cambia sin deformar los cantos
  const base = (() => { const g = new THREE.BoxGeometry(1, 1, 1, 5, 5, 5).toNonIndexed(), p = g.attributes.position, nn = g.attributes.normal, v = new THREE.Vector3(), q = new THREE.Vector3(), r = .13, b = .5 - r;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); q.copy(v); q.set(q.x - Math.sign(q.x) * .1, q.y - Math.sign(q.y) * .1, q.z - Math.sign(q.z) * .1).normalize(); p.setXYZ(i, b * Math.sign(v.x) + q.x * r, b * Math.sign(v.y) + q.y * r, b * Math.sign(v.z) + q.z * r); nn.setXYZ(i, q.x, q.y, q.z); } g.deleteAttribute('uv'); return g; })();
  const bp = base.attributes.position.array;
  const shape = (m, w, h) => { if (Math.abs(m.userData.h - h) < 1e-4 && Math.abs(m.userData.w - w) < 1e-4) return; m.userData.h = h; m.userData.w = w; const H = Math.max(h, .32), sy = h / H; const a = m.geometry.attributes.position; for (let i = 0; i < a.array.length; i += 3) { a.array[i] = bp[i] + Math.sign(bp[i]) * (w - 1) / 2; a.array[i + 1] = (bp[i + 1] + Math.sign(bp[i + 1]) * (H - 1) / 2) * sy; } a.needsUpdate = true; m.geometry.computeBoundingSphere(); };
  // luz de estudio para los reflejos y vidrio: más transparente de frente, más brillante en los bordes
  const env = (() => { const s = new THREE.Scene(), add = (c, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }; s.background = new THREE.Color(.5, .58, .7); add([5, 5, 5], 7, 3, 0, 7, 2); add([3.2, 3.5, 4], 2, 8, -7, 2, 2); add([4, 3.4, 3], 1.6, 7, 7, 2, 3); add([.2, .25, .4], 14, 14, 0, -6, 0); const p = new THREE.PMREMGenerator(gl), t = p.fromScene(s, .03).texture; p.dispose(); return t; })();
  const rim = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <output_fragment>', 'float fr = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.2);\ndiffuseColor.a *= mix(.74, 1., fr);\noutgoingLight += diffuseColor.rgb * .12 + fr * .3;\n#include <output_fragment>'); };
  const glass = () => { const m = new THREE.MeshPhysicalMaterial({ roughness: .12, clearcoat: 1, clearcoatRoughness: .04, envMap: env, envMapIntensity: .75, transparent: true }); m.onBeforeCompile = rim; return m; };
  const mk = () => { const m = new THREE.Mesh(base.clone(), glass()); m.castShadow = m.receiveShadow = true; m.userData = { h: 1, w: 1 }; scene.add(m); return m; };
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1, .5, 1), new THREE.MeshStandardMaterial({ color: 0x9fb0c8, roughness: .5, envMap: env, envMapIntensity: .3, transparent: true, opacity: .5 })); floor.receiveShadow = true; floor.position.y = -.26; scene.add(floor);

  const B = new Map(), col = new THREE.Color(); let tops = [], first = true, labels = [], box = { x0: -2, x1: 2, z0: -1, z1: 1, y: 2 }, cb = { ...box }, th = .32, ph = .5, dist = 20, gap = 0, zk = 1, pads = [0, 0, 0], focus = null, off = [0, 0], raf = 0, last = 0, W = 0, H = 0, still = 0;
  const wake = () => { still = 0; if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };

  function set(s, snap) {
    const seen = new Set();
    for (const b of s.blocks) {
      seen.add(b.id); let o = B.get(b.id);
      if (!o) { const f = b.from && B.get(b.from); o = { m: mk(), c: f ? { ...f.c } : { x: b.x, y: b.y + 5 + Math.random(), z: b.z, h: b.h, w: b.w, o: 0 } }; o.m.material.color.set(b.color).convertSRGBToLinear(); B.set(b.id, o); }
      o.t = { x: b.x, y: b.y + (b.hot ? .3 : 0), z: b.z, h: b.h, w: b.w, o: b.ghost ? .28 : 1 }; o.col = b.color; o.hot = b.hot; o.tip = b.tip; o.o = b.o; o.dead = false;
    }
    for (const [id, o] of B) if (!seen.has(id)) { o.dead = true; o.t = { ...o.t, y: -2.5, o: 0 }; }
    labels.forEach(l => l.el.remove());
    labels = s.labels.map(l => { const el = document.createElement('div'); el.className = l.cls; if (l.cls === 'g') { el.append(l.text); const b = document.createElement('b'); b.textContent = l.sub; if (l.sub !== '') el.append(b); } else { el.textContent = l.text; if (l.sub) { const q = document.createElement('small'); q.textContent = l.sub; el.append(q); } } tags.append(el); return { ...l, el, w: el.offsetWidth, h: el.offsetHeight }; });
    if (s.blocks.length) { const g = s.blocks; tops = g.map(b => [b.x, b.y + b.h + .5, b.z]); box = { x0: Math.min(...g.map(b => b.x - b.w / 2)) - (s.pad || .5), x1: Math.max(...g.map(b => b.x + b.w / 2)) + .5, z0: Math.min(...g.map(b => b.z)) - 1, z1: Math.max(...g.map(b => b.z)) + 1, y: Math.max(1.6, ...g.map(b => b.y + b.h)) + .5 }; }
    if (snap || calm) { cb = { ...box }; first = true; for (const o of B.values()) if (!o.dead) { o.c = { ...o.t }; o.m.material.color.set(o.hot ? '#ffd60a' : o.col).convertSRGBToLinear(); } }
    wake();
  }
  const v = new THREE.Vector3();
  function aim() {
    // acerca la cámara hasta que la escena llene el hueco libre entre los paneles, y la centra ahí
    const [pt0, pb0, pl0] = pads, aw = Math.max(60, W - pl0 - 28), ah = Math.max(50, H - pt0 - pb0 - 44); cam.clearViewOffset();
    const cx = (cb.x0 + cb.x1) / 2, cz = (cb.z0 + cb.z1) / 2, dir = new THREE.Vector3(Math.sin(th) * Math.cos(ph), Math.sin(ph), Math.cos(th) * Math.cos(ph)), look = new THREE.Vector3(cx, cb.y * .42, cz);
    const pts = [[box.x0, -.5, box.z0], [box.x1, -.5, box.z0], [box.x0, -.5, box.z1], [box.x1, -.5, box.z1], ...tops];
    const at = d => { cam.position.copy(look).addScaledVector(dir, d); cam.lookAt(look); cam.updateMatrixWorld(); let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const q of pts) { v.set(...q).project(cam); if (v.z > 1) return null; const x = v.x * W / 2, y = -v.y * H / 2; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y); } return [a, b, c, e]; };
    let lo = 3, hi = 160; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2, q = at(m); q && q[1] - q[0] < aw && q[3] - q[2] < ah ? hi = m : lo = m; }
    gap = Math.abs(hi - dist); dist = first || calm ? hi : dist + (hi - dist) * zk; const q = at(dist) || [0, 0, 0, 0], sx = pl0 / 2 - (q[0] + q[1]) / 2, sy = (pt0 + 26 - pb0) / 2 - (q[2] + q[3]) / 2;
    off = first || calm ? [sx, sy] : [off[0] + (sx - off[0]) * zk, off[1] + (sy - off[1]) * zk]; gap = Math.max(gap, Math.abs(sx - off[0]) / 40, Math.abs(sy - off[1]) / 40); first = false; cam.setViewOffset(W, H, -off[0], -off[1], W, H);
    const r = Math.max(cb.x1 - cb.x0, cb.z1 - cb.z0, cb.y) * .75 + 2; sun.position.set(cx - r * .7, r * 1.7, cz + r * .8); sun.target.position.set(cx, 0, cz); const c = sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = .1; c.far = r * 5; c.updateProjectionMatrix();
    floor.scale.set(cb.x1 - cb.x0 + .3, 1, cb.z1 - cb.z0); floor.position.x = cx; floor.position.z = cz;
  }
  function tick(now) {
    raf = 0; const dt = Math.min(.05, (now - last) / 1000), k = calm ? 1 : 1 - Math.exp(-dt * 7.5); last = now; let mv = 0;
    for (const p in cb) { const d = box[p] - cb[p]; mv = Math.max(mv, Math.abs(d)); cb[p] += d * k; }
    for (const [id, o] of B) {
      for (const p in o.c) { const d = o.t[p] * (p === 'o' && focus && !(o.o || []).some(z => focus.has(z)) ? .2 : 1) - o.c[p]; mv = Math.max(mv, Math.abs(d)); o.c[p] += d * k; }
      if (o.dead && o.c.o < .03) { scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); B.delete(id); continue; }
      const m = o.m, mt = m.material; shape(m, o.c.w, Math.max(.15, o.c.h)); m.position.set(o.c.x, o.c.y + Math.max(.15, o.c.h) / 2, o.c.z);
      mt.opacity = o.c.o; mt.depthWrite = o.c.o > .6; m.castShadow = o.c.o > .6; mt.color.lerp(col.set(o.hot ? '#ffd60a' : o.col).convertSRGBToLinear(), k);
    }
    zk = k; draw(); if (mv < .002 && gap < .01) still++; if (still < 3) raf = requestAnimationFrame(tick);
  }
  function draw() {
    if (!W) return; aim(); gl.render(scene, cam);
    const put = []; // etiquetas: se ocultan las que chocarían con otra ya colocada
    for (const l of labels) {
      const o = l.on && B.get(l.on); v.set(o ? o.c.x : l.x, (o ? o.c.y + Math.max(.15, o.c.h) : l.y) + (l.dy || 0), o ? o.c.z : l.z).project(cam);
      let x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H; const f = l.cls === 'name' ? 1 : .5; x = Math.max(4, Math.min(W - l.w - 4, x - l.w * f)); y = Math.max(pads[0] + 2, Math.min(H - pads[1] - l.h, y - (l.cls === 'name' ? l.h / 2 : l.h + 3)));
      const bump = q => put.some(p => x < p[0] + p[2] + 1 && x + l.w + 1 > p[0] && q < p[1] + p[3] - 1 && q + l.h - 1 > p[1]);
      if (l.cls === 'g') for (const d of [0, 12, 24, 36, -14]) if (!bump(y + d) && y + d > pads[0]) { y += d; break; }
      const hit = bump(y);
      l.el.style.visibility = hit ? 'hidden' : 'visible'; l.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; if (!hit) put.push([x, y, l.w, l.h]);
    }
  }
  const size = () => { const r = stage.getBoundingClientRect(); if (!r.width || !r.height) return; W = r.width; H = r.height; pads = inset(); gl.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); wake(); };
  const ro = new ResizeObserver(size); ro.observe(stage); document.querySelectorAll('#say,#dock').forEach(e => ro.observe(e)); size(); document.fonts?.ready.then(() => { labels.forEach(l => { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }); wake(); });
  // girar con el dedo o el ratón; doble clic vuelve a la vista inicial
  let dr = null; const ray = new THREE.Raycaster(), pt = new THREE.Vector2();
  const over = e => { const r = stage.getBoundingClientRect(); pt.set((e.clientX - r.left) / W * 2 - 1, 1 - (e.clientY - r.top) / H * 2); ray.setFromCamera(pt, cam); const h = ray.intersectObjects([...B.values()].map(o => o.m))[0], o = h && [...B.values()].find(q => q.m === h.object); if (o?.tip && !o.dead) { pop.textContent = o.tip; pop.style.display = 'block'; pop.style.left = Math.max(4, Math.min(W - pop.offsetWidth - 4, e.clientX - r.left + 14)) + 'px'; pop.style.top = Math.max(4, Math.min(H - pop.offsetHeight - 4, e.clientY - r.top + 14)) + 'px'; } else pop.style.display = 'none'; onHover(o && !o.dead && o.o || null); };
  stage.addEventListener('pointerdown', e => { dr = [e.clientX, e.clientY, th, ph]; stage.setPointerCapture(e.pointerId); over(e); });
  stage.addEventListener('pointermove', e => { if (!dr) return over(e); if (Math.hypot(e.clientX - dr[0], e.clientY - dr[1]) > 4) pop.style.display = 'none'; th = Math.max(-1.3, Math.min(1.3, dr[2] - (e.clientX - dr[0]) * .007)); if (e.pointerType === 'mouse') ph = Math.max(.12, Math.min(1.4, dr[3] + (e.clientY - dr[1]) * .006)); wake(); });
  for (const n of ['pointerup', 'pointercancel']) stage.addEventListener(n, () => dr = null);
  stage.addEventListener('pointerleave', () => { pop.style.display = 'none'; onHover(null); });
  stage.addEventListener('dblclick', () => { th = .32; ph = .5; wake(); });
  return { set, size, aspect: () => W && H ? (W - pads[2]) / Math.max(80, H - pads[0] - pads[1]) : 1.6, focus: l => { focus = l && l.length ? new Set(l) : null; wake(); } };
}
