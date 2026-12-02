/* The Snowball Run.
   "Life is like a snowball. The important thing is finding wet snow and a really long hill."
   A snowball rolls down a 60-year mountain (1965 → 2025). Each year it grows or shrinks by
   Berkshire's actual per-share return. Gold crystals = Berkshire's year, ice pillars = S&P 500,
   red shards = down years. */
(function () {
  'use strict';
  const P = window.PERF, N = P.brk.length, FIRST = P.first, LAST = FIRST + N - 1;
  const SP = 7, DROP = 0.24 * SP;
  const MARK = {
    1965: 'Buffett takes control of Berkshire', 1967: 'National Indemnity: the float engine', 1972: 'See’s Candies',
    1974: 'Bear market: Berkshire stock halves', 1976: 'The GEICO rescue', 1983: 'Mrs. B’s handshake deal',
    1987: 'Black Monday', 1988: 'Coca-Cola', 1991: 'Salomon crisis', 1996: 'All of GEICO',
    1998: 'LTCM collapses', 1999: 'Dot-com mania', 2000: 'The bubble bursts', 2008: 'Financial crisis',
    2009: 'BNSF: all-in on America', 2011: 'U.S. downgraded', 2016: 'Apple', 2020: 'COVID crash',
    2023: 'Farewell, Charlie', 2024: '$300B+ cash pile', 2025: 'Buffett hands the reins to Abel'
  };
  const money = (x) => x >= 1e9 ? '$' + (x / 1e9).toFixed(2) + 'B' : x >= 1e6 ? '$' + (x / 1e6).toFixed(2) + 'M' : '$' + Math.round(x).toLocaleString('en-US');
  const sstep = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const softT = (t) => t <= N ? t : N + 1.6 * Math.tanh((t - N) / 1.6);
  const gY = (t) => -DROP * softT(t);
  const pX = (t) => 9 * Math.sin(t * 0.12) + 4 * Math.sin(t * 0.045 + 1.3);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let THREE, renderer, scene, camera, composer, bloom, controls, clock;
  let ball, keyLight, sky, flakes, spray, coins, dynamic, hud;
  const tmp = new THREE_V(), tmp2 = new THREE_V();
  function THREE_V() { return window.THREE ? new window.THREE.Vector3() : null; }

  function pathPos(t, v) { return v.set(pX(t), gY(t), -t * SP); }
  function tangent(t, v) { const a = pathPos(t - 0.05, new THREE.Vector3()), b = pathPos(t + 0.05, new THREE.Vector3()); return v.subVectors(b, a).normalize(); }
  function terrainY(x, z) {
    const t = -z / SP, d = Math.abs(x - pX(t)), m = sstep(4.5, 24, d);
    const bumps = Math.sin(x * 0.11) * Math.cos(z * 0.07) * 3.2 + Math.sin(x * 0.043 + z * 0.021) * 5 + Math.sin(x * 0.31 + z * 0.17) * 0.8 + d * 0.24;
    return gY(Math.max(t, -8)) + m * bumps;
  }
  function multAt(t, j0) {
    if (t <= j0) return 1;
    const tt = Math.min(t, N), k = Math.floor(tt); let m = 1;
    for (let j = j0; j < k; j++) m *= 1 + P.brk[j] / 100;
    if (k < N) m *= Math.pow(1 + P.brk[k] / 100, tt - k);
    return m;
  }
  const radiusFor = (m) => 0.75 + 0.52 * Math.log10(Math.max(m, 0.2));

  // ---------- textures & sprites ----------
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }
  function sprite(tex, w, h) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })); s.scale.set(w, h, 1); return s; }
  function textSprite(lines, opt) {
    opt = opt || {};
    const pad = 28, W = 1024, fsA = opt.big || 86, fsB = opt.small || 44;
    const H = pad * 2 + fsA + (lines[1] ? fsB + 16 : 0);
    const tex = canvasTex(W, H, (ctx) => {
      if (opt.panel) {
        ctx.fillStyle = 'rgba(12,18,30,0.82)'; roundRect(ctx, 4, 4, W - 8, H - 8, 22); ctx.fill();
        ctx.strokeStyle = opt.color || '#d9a441'; ctx.lineWidth = 5; ctx.stroke();
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillStyle = opt.color || '#ffd27a';
      ctx.font = (opt.serif ? '400 ' : '500 ') + fsA + 'px ' + (opt.serif ? '"Libre Caslon Text", Georgia, serif' : '"IBM Plex Mono", monospace');
      fit(ctx, lines[0], W - pad * 2); ctx.fillText(lines[0], W / 2, pad);
      if (lines[1]) { ctx.fillStyle = opt.sub || '#ece6d8'; ctx.font = '400 ' + fsB + 'px "Libre Caslon Text", Georgia, serif'; fit(ctx, lines[1], W - pad * 2); ctx.fillText(lines[1], W / 2, pad + fsA + 16); }
    });
    const scale = opt.scale || 8;
    return sprite(tex, scale, scale * H / W);
  }
  function fit(ctx, text, max) { let fs = parseInt(ctx.font.match(/(\d+)px/)[1], 10); while (ctx.measureText(text).width > max && fs > 12) { fs -= 2; ctx.font = ctx.font.replace(/\d+px/, fs + 'px'); } }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  const pointsVS = 'attribute float alpha; varying float vA; uniform float size; uniform float maxPx; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); float d = -mv.z; vA = alpha * smoothstep(1.5, 7.0, d); gl_PointSize = min(size * (0.35 + alpha) / max(d, 0.1), maxPx); gl_Position = projectionMatrix * mv; }';
  const pointsFS = 'varying float vA; uniform vec3 color; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(color, vA * (1.0 - d * 2.0)); }';
  function particleSystem(n, size, color, maxPx) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(n), 1));
    const m = new THREE.ShaderMaterial({ uniforms: { size: { value: size * (window.devicePixelRatio || 1) }, maxPx: { value: maxPx * (window.devicePixelRatio || 1) }, color: { value: new THREE.Color(color) } }, vertexShader: pointsVS, fragmentShader: pointsFS, transparent: true, depthWrite: false });
    const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
  }

  // ---------- world ----------
  function build() {
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x2b2d4a, 0.0062);

    // dusk sky dome
    sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x070b1c) }, mid: { value: new THREE.Color(0x2f3156) }, hor: { value: new THREE.Color(0xd08a55) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top, mid, hor; varying vec3 vP; void main(){ float h = vP.y; vec3 c = mix(hor, mid, smoothstep(-0.05, 0.16, h)); c = mix(c, top, smoothstep(0.16, 0.6, h)); gl_FragColor = vec4(c, 1.0); }'
    }));
    scene.add(sky);
    // stars
    const sg = new THREE.BufferGeometry(), sp = [];
    for (let i = 0; i < 1400; i++) { const u = Math.random() * Math.PI * 2, v = 0.12 + Math.random() * 0.88; const r = 700; sp.push(Math.cos(u) * Math.sqrt(1 - v * v) * r, v * r, Math.sin(u) * Math.sqrt(1 - v * v) * r); }
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    sky.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 })));

    // lights
    scene.add(new THREE.HemisphereLight(0xbcd0ff, 0x2a2030, 0.42));
    keyLight = new THREE.DirectionalLight(0xffcf96, 0.8);
    keyLight.castShadow = renderer.shadowMap.enabled;
    keyLight.shadow.mapSize.set(1024, 1024);
    Object.assign(keyLight.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 120 });
    scene.add(keyLight, keyLight.target);
    const rim = new THREE.DirectionalLight(0x9fb8ff, 0.55); rim.position.set(10, 20, -60); scene.add(rim);

    // the long hill
    const zMax = 60, zMin = -(N + 26) * SP, L = zMax - zMin;
    const tg = new THREE.PlaneGeometry(240, L, 96, 330); tg.rotateX(-Math.PI / 2); tg.translate(0, 0, (zMax + zMin) / 2);
    const pos = tg.attributes.position, cols = new Float32Array(pos.count * 3), cA = new THREE.Color(0xaab6cf), cB = new THREE.Color(0x56658c);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), y = terrainY(x, z); pos.setY(i, y);
      const d = Math.abs(x - pX(-z / SP)), k = sstep(3, 40, d) * 0.6 + Math.random() * 0.08;
      const c = cA.clone().lerp(cB, k); cols.set([c.r, c.g, c.b], i * 3);
    }
    tg.setAttribute('color', new THREE.BufferAttribute(cols, 3)); tg.computeVertexNormals();
    const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, flatShading: true }));
    terrain.receiveShadow = true; scene.add(terrain);
    // groomed track
    const trackPts = []; for (let t = -6; t <= N + 6; t += 0.25) trackPts.push(pathPos(t, new THREE.Vector3()).add(new THREE.Vector3(0, 0.04, 0)));
    const curve = new THREE.CatmullRomCurve3(trackPts);
    const trackGlow = new THREE.Mesh(new THREE.TubeGeometry(curve, 600, 0.06, 6, false), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.55 }));
    scene.add(trackGlow);

    // distant peaks
    const peakMat = new THREE.MeshStandardMaterial({ color: 0x7d8db3, roughness: 1, flatShading: true });
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1, z = 40 - i * ((N + 30) * SP / 26), h = 40 + Math.random() * 60;
      const c = new THREE.Mesh(new THREE.ConeGeometry(25 + Math.random() * 25, h, 5 + (i % 3)), peakMat);
      const x = side * (95 + Math.random() * 50); c.position.set(x, terrainY(x, z) + h / 2 - 6, z); c.rotation.y = Math.random() * 3; scene.add(c);
    }

    // the record: crystals, ice pillars, shards, gates, signs
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9a441, emissive: 0xc48a1e, emissiveIntensity: 0.22, metalness: 0.4, roughness: 0.3, flatShading: true });
    const goldHot = gold.clone(); goldHot.emissiveIntensity = 0.75;
    const red = new THREE.MeshStandardMaterial({ color: 0xd9533f, emissive: 0xc23a28, emissiveIntensity: 0.9, roughness: 0.4, flatShading: true });
    const ice = new THREE.MeshStandardMaterial({ color: 0xa8c4ff, emissive: 0x34507f, emissiveIntensity: 0.5, transparent: true, opacity: 0.62, roughness: 0.15, flatShading: true });
    const arch = new THREE.MeshStandardMaterial({ color: 0xbfd4ff, emissive: 0x7fa6ff, emissiveIntensity: 0.9 });
    const post = new THREE.MeshStandardMaterial({ color: 0x3a3f55, roughness: 0.8 });
    const up = new THREE.Vector3(0, 1, 0), tv = new THREE.Vector3(), side = new THREE.Vector3(), p = new THREE.Vector3();
    window.__crystals = [];
    for (let j = 0; j < N; j++) {
      const y = FIRST + j, r = P.brk[j], s = P.spx[j], t = j + 0.5;
      pathPos(t, p); tangent(t, tv); side.crossVectors(tv, up).normalize();
      if (r >= 0) {
        const h = Math.max(0.6, r * 0.1);
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.95, h, 6), r > 50 ? goldHot : gold); body.position.y = h / 2;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 6), r > 50 ? goldHot : gold); cap.position.y = h + 0.55;
        g.add(body, cap); const q = p.clone().addScaledVector(side, -5.6); g.position.set(q.x, terrainY(q.x, q.z) - 0.2, q.z); scene.add(g);
        window.__crystals.push({ g, j });
      } else {
        const h = 1 + Math.abs(r) * 0.13;
        for (let k = 0; k < 4; k++) {
          const sh = new THREE.Mesh(new THREE.ConeGeometry(0.55, h * (0.7 + k * 0.12), 5), red);
          const off = (k % 2 ? 1 : -1) * (3.4 + (k >> 1) * 1.6), q = p.clone().addScaledVector(side, off).addScaledVector(tv, (k - 1.5) * 0.9);
          sh.position.set(q.x, terrainY(q.x, q.z) + h * 0.3, q.z); sh.rotation.z = -Math.sign(off) * 0.45; sh.rotation.y = Math.atan2(tv.x, tv.z); scene.add(sh);
        }
      }
      const ih = Math.max(0.4, Math.abs(s) * 0.1);
      const ip = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, ih, 6), ice);
      const q2 = p.clone().addScaledVector(side, 5.6); ip.position.set(q2.x, terrainY(q2.x, q2.z) + (s >= 0 ? ih / 2 : -ih / 2 + 0.3), q2.z); scene.add(ip);

      if (y % 10 === 0) {
        const a = new THREE.Mesh(new THREE.TorusGeometry(6.6, 0.16, 8, 64, Math.PI), arch);
        pathPos(j, p); tangent(j, tv); a.position.copy(p); a.rotation.y = Math.atan2(tv.x, tv.z); scene.add(a);
        const l = textSprite([y + 's'], { color: '#cfe0ff', scale: 5 }); l.position.copy(p).add(new THREE.Vector3(0, 8, 0)); scene.add(l);
      }
      if (MARK[y]) {
        const sd = (Object.keys(MARK).indexOf(String(y)) % 2) ? 1 : -1;
        const q = p.copy(pathPos(t, p)).addScaledVector(side, sd * 11.5), gy = terrainY(q.x, q.z);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 6, 6), post); pole.position.set(q.x, gy + 3, q.z); scene.add(pole);
        const sg2 = textSprite([String(y), MARK[y]], { panel: true, color: r < 0 ? '#ff8a78' : '#ffd27a', big: 70, small: 50, scale: 8.5 });
        sg2.position.set(q.x, gy + 7.4, q.z); scene.add(sg2);
      }
    }
    // finish: Omaha, 2025
    pathPos(N + 4.2, p); tangent(N + 4.2, tv);
    const fin = new THREE.Mesh(new THREE.TorusGeometry(9, 0.3, 10, 64, Math.PI), goldHot); fin.position.copy(p); fin.rotation.y = Math.atan2(tv.x, tv.z); scene.add(fin);
    const fl = textSprite(['OMAHA', 'Where the hill ends'], { color: '#ffd27a', serif: false, scale: 7 }); fl.position.copy(p).add(new THREE.Vector3(0, 11.5, 0)); scene.add(fl);
    // memorial stone at the foot of the hill
    pathPos(N + 6.6, p); const my = terrainY(p.x, p.z);
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.6, 9, 4), new THREE.MeshStandardMaterial({ color: 0x2a3142, roughness: 0.55, metalness: 0.2, flatShading: true }));
    stone.position.set(p.x, my + 4.3, p.z); stone.rotation.y = Math.PI / 4; scene.add(stone);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb43a, emissiveIntensity: 1.6 }));
    flame.position.set(p.x, my + 9.4, p.z); scene.add(flame); window.__flame = flame;
    const ms = textSprite(['WARREN E. BUFFETT', '1930 \u2013 2026 \u00b7 Thank you for the letters'], { panel: true, color: '#ffe3a1', big: 76, small: 50, scale: 14 });
    ms.position.set(p.x, my + 13, p.z); scene.add(ms);

    // snowball
    const snowTex = canvasTex(512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#d4dae6'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { const v = 170 + Math.random() * 60 | 0; ctx.fillStyle = `rgb(${v},${v},${Math.min(255, v + 10)})`; ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, Math.random() * 3.2, 0, 7); ctx.fill(); }
      ctx.fillStyle = 'rgba(217,164,65,0.55)'; ctx.fillRect(0, h * 0.47, w, h * 0.06);
    });
    ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), new THREE.MeshStandardMaterial({ map: snowTex, bumpMap: snowTex, bumpScale: 0.06, roughness: 0.85, emissive: 0x1a1d28 }));
    ball.castShadow = true; scene.add(ball);

    // particles
    flakes = particleSystem(2200, 26, 0xdfe6f5, 6);
    const fa = flakes.geometry.attributes, fp = fa.position.array;
    for (let i = 0; i < 2200; i++) { fp[i * 3] = (Math.random() - 0.5) * 90; fp[i * 3 + 1] = Math.random() * 50; fp[i * 3 + 2] = (Math.random() - 0.5) * 90; fa.alpha.array[i] = 0.25 + Math.random() * 0.5; }
    scene.add(flakes);
    spray = particleSystem(1400, 60, 0xaab6cf, 12); spray.userData = { v: new Float32Array(1400 * 3), life: new Float32Array(1400), next: 0 }; scene.add(spray);

    // coins
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xffc34d, emissive: 0xffa31a, emissiveIntensity: 0.7, metalness: 0.8, roughness: 0.25 });
    coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 18), coinMat, 320);
    coins.userData = { p: new Float32Array(320 * 3), v: new Float32Array(320 * 3), r: new Float32Array(320 * 3), on: false };
    coins.visible = false; coins.frustumCulled = false; scene.add(coins);

    dynamic = new THREE.Group(); scene.add(dynamic);
  }

  // ---------- run state ----------
  let st = null;
  function play(s) {
    if (!renderer) return;
    while (dynamic.children.length) dynamic.remove(dynamic.children[0]);
    coins.visible = false; coins.userData.on = false;
    const birth = s.year, j0 = Math.max(0, Math.min(N, birth - FIRST));
    const tStart = birth < FIRST ? -3.5 : birth > LAST ? N + 2.2 : j0;
    const tEnd = N + 2.2;
    // birth gate
    const gp = pathPos(tStart, new THREE.Vector3()), gt = tangent(tStart, new THREE.Vector3());
    const gate = new THREE.Mesh(new THREE.TorusGeometry(7.6, 0.34, 10, 72, Math.PI), new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb43a, emissiveIntensity: 0.75 }));
    gate.position.copy(gp); gate.rotation.y = Math.atan2(gt.x, gt.z); dynamic.add(gate);
    const glow = new THREE.PointLight(0xffb43a, 0.5, 18, 2); glow.position.copy(gp).add(new THREE.Vector3(0, 6, 0)); dynamic.add(glow);
    const lab = textSprite([s.name ? s.name.toUpperCase() : 'YOU', 'born ' + birth], { color: '#ffe3a1', big: 92, small: 60, scale: 10 });
    lab.position.copy(gp).add(new THREE.Vector3(0, 11, 0)); dynamic.add(lab);
    if (birth < FIRST) {
      const pre = textSprite(['1930–1964', 'Buffett’s years before Berkshire'], { panel: true, color: '#cfe0ff', big: 66, small: 48, scale: 8 });
      const q = gp.clone().add(new THREE.Vector3(-11, 6, 0)); pre.position.copy(q); dynamic.add(pre);
    }
    st = { s, j0, t: tStart, tStart, tEnd, phase: 'intro', clock: 0, lastYear: null, shake: 0, mult: 1, finishT: 0 };
    ball.quaternion.identity();
    controls.enabled = false; controls.autoRotate = false;
    // place camera in front of the gate, looking back uphill at it
    const r0 = radiusFor(1);
    camera.position.copy(gp).addScaledVector(new THREE.Vector3().crossVectors(gt, new THREE.Vector3(0, 1, 0)).normalize(), 15).addScaledVector(gt, 5).add(new THREE.Vector3(0, 5, 0));
    controls.target.copy(gp).add(new THREE.Vector3(0, r0 + 2, 0));
    if (birth > LAST) { st.phase = 'run'; st.t = tEnd; }
    if (reduce) { st.t = tEnd; st.phase = 'run'; }
    setTicker(birth > LAST ? '2025: Buffett hands the CEO role to Greg Abel' : birth < FIRST ? 'Born ' + birth + '. Berkshire’s story begins in 1965. Your $1,000 waits at the top of the hill.' : 'Your $1,000 starts rolling in ' + birth + '…', true);
  }
  function skip() { if (st && st.phase !== 'done') { st.t = st.tEnd; st.phase = 'run'; } }

  let tickTimer = 0;
  function setTicker(text, hold) {
    if (!hud.ticker) return;
    hud.ticker.textContent = text; hud.ticker.classList.add('on');
    tickTimer = hold ? 3.2 : 1.8;
  }

  function emitSpray(at, back, sideV, r, speed, dt) {
    const u = spray.userData, pa = spray.geometry.attributes.position.array, aa = spray.geometry.attributes.alpha.array;
    const n = Math.min(40, Math.floor(speed * 14 * dt * (0.6 + r * 0.4)) + 1);
    for (let i = 0; i < n; i++) {
      const k = u.next = (u.next + 1) % 1400;
      const sd = (Math.random() - 0.5) * 2;
      pa[k * 3] = at.x + sideV.x * sd * r * 0.8; pa[k * 3 + 1] = at.y + 0.1; pa[k * 3 + 2] = at.z + sideV.z * sd * r * 0.8;
      const sp = 2 + speed * 0.9;
      u.v[k * 3] = back.x * sp * Math.random() + sideV.x * sd * 3; u.v[k * 3 + 1] = 2 + Math.random() * (3 + r); u.v[k * 3 + 2] = back.z * sp * Math.random() + sideV.z * sd * 3;
      u.life[k] = 0.6 + Math.random() * 0.6; aa[k] = 1;
    }
  }
  function burstCoins(at, r) {
    const u = coins.userData; coins.visible = true; u.on = true;
    for (let i = 0; i < 320; i++) {
      u.p.set([at.x, at.y + r, at.z], i * 3);
      const a = Math.random() * Math.PI * 2, s = 4 + Math.random() * 9;
      u.v.set([Math.cos(a) * s, 10 + Math.random() * 14, Math.sin(a) * s], i * 3);
      u.r.set([Math.random() * 6, Math.random() * 6, Math.random() * 6], i * 3);
    }
  }

  const m4 = new THREE_M4(), qn = new THREE_Q(), eu = new THREE_E(), one = new THREE_V();
  function THREE_M4() { return window.THREE ? new window.THREE.Matrix4() : null; }
  function THREE_Q() { return window.THREE ? new window.THREE.Quaternion() : null; }
  function THREE_E() { return window.THREE ? new window.THREE.Euler() : null; }

  function frame() {
    const dt = Math.min(0.05, clock.getDelta());
    const time = clock.elapsedTime;
    if (st) step(dt, time);
    // falling snow wraps around the camera
    const fp = flakes.geometry.attributes.position.array, c = camera.position;
    for (let i = 0; i < 2200; i++) {
      let x = fp[i * 3], y = fp[i * 3 + 1] - dt * (2.2 + (i % 7) * 0.35), z = fp[i * 3 + 2];
      x += Math.sin(time * 0.7 + i) * dt * 0.6;
      x = ((x - c.x + 45) % 90 + 90) % 90 + c.x - 45; z = ((z - c.z + 45) % 90 + 90) % 90 + c.z - 45;
      if (y < c.y - 25) y += 50; if (y > c.y + 25) y -= 50;
      fp[i * 3] = x; fp[i * 3 + 1] = y; fp[i * 3 + 2] = z;
    }
    flakes.geometry.attributes.position.needsUpdate = true;
    // spray physics
    const u = spray.userData, pa = spray.geometry.attributes.position.array, aa = spray.geometry.attributes.alpha.array;
    for (let k = 0; k < 1400; k++) {
      if (u.life[k] <= 0) { aa[k] = 0; continue; }
      u.life[k] -= dt; u.v[k * 3 + 1] -= 14 * dt;
      pa[k * 3] += u.v[k * 3] * dt; pa[k * 3 + 1] += u.v[k * 3 + 1] * dt; pa[k * 3 + 2] += u.v[k * 3 + 2] * dt;
      aa[k] = Math.max(0, u.life[k]) * 0.42;
    }
    spray.geometry.attributes.position.needsUpdate = true; spray.geometry.attributes.alpha.needsUpdate = true;
    // coins
    if (coins.userData.on) {
      const cu = coins.userData;
      for (let i = 0; i < 320; i++) {
        const o = i * 3; cu.v[o + 1] -= 22 * dt;
        cu.p[o] += cu.v[o] * dt; cu.p[o + 1] += cu.v[o + 1] * dt; cu.p[o + 2] += cu.v[o + 2] * dt;
        const gy = terrainY(cu.p[o], cu.p[o + 2]) + 0.05;
        if (cu.p[o + 1] < gy) { cu.p[o + 1] = gy; cu.v[o + 1] *= -0.28; cu.v[o] *= 0.55; cu.v[o + 2] *= 0.55; cu.r[o] *= 0.6; cu.r[o + 2] *= 0.6; }
        eu.set(cu.r[o] * time, cu.r[o + 1] * time, cu.r[o + 2] * time); qn.setFromEuler(eu);
        m4.compose(tmp.set(cu.p[o], cu.p[o + 1], cu.p[o + 2]), qn, one.set(1, 1, 1)); coins.setMatrixAt(i, m4);
      }
      coins.instanceMatrix.needsUpdate = true;
    }
    if (window.__flame) window.__flame.scale.setScalar(1 + Math.sin(time * 3.1) * 0.12 + Math.sin(time * 7.3) * 0.05);
    // crystals pulse
    for (const c2 of window.__crystals) c2.g.scale.y = 1 + Math.sin(time * 2 + c2.j) * 0.02;
    sky.position.copy(camera.position);
    if (tickTimer > 0) { tickTimer -= dt; if (tickTimer <= 0 && hud.ticker) hud.ticker.classList.remove('on'); }
    controls.update();
    draw();
  }

  const bp = new THREE_V(), tv = new THREE_V(), sv = new THREE_V(), prev = new THREE_V(), camGoal = new THREE_V(), lookGoal = new THREE_V();
  function step(dt, time) {
    st.clock += dt;
    if (st.phase === 'intro') { if (st.clock > 1.8) { st.phase = 'run'; st.runClock = 0; } }
    else if (st.phase === 'run') {
      st.runClock = (st.runClock || 0) + dt;
      let yps = Math.min(7.5, 1.4 + st.runClock * 1.05);
      if (st.t > N - 0.5) yps *= Math.max(0.12, (st.tEnd - st.t) / 2.7);
      st.t = Math.min(st.tEnd, st.t + yps * dt);
      st.speed = yps;
      if (st.t >= st.tEnd - 0.01) { st.phase = 'finish'; st.finishT = 0; }
    }
    const m = st.s.year > LAST ? 1 : multAt(st.t, st.j0);
    st.mult = m;
    const r = radiusFor(m) * (1 + Math.sin(time * 9) * 0.012 * (st.phase === 'run' ? 1 : 0));
    prev.copy(ball.position);
    pathPos(st.t, bp); tangent(st.t, tv); sv.crossVectors(tv, one.set(0, 1, 0)).normalize();
    ball.position.set(bp.x, bp.y + r * 0.96, bp.z); ball.scale.setScalar(r);
    const dist = prev.distanceTo(ball.position);
    if (dist > 0 && dist < 20) { const axis = tmp2.crossVectors(one.set(0, 1, 0), tv).normalize(); ball.quaternion.premultiply(qn.setFromAxisAngle(axis, dist / r)); }
    if (st.phase === 'run' && st.speed) emitSpray(bp, tmp.copy(tv).negate(), sv, r, st.speed, dt);

    // year crossings → HUD + ticker + shake
    const k = Math.floor(st.t), yr = st.t < 0 ? null : Math.min(LAST, FIRST + k);
    if (st.phase !== 'intro' && yr !== null && yr !== st.lastYear && st.t >= st.j0) {
      st.lastYear = yr;
      const rr = P.brk[yr - FIRST];
      if (rr !== undefined && st.t < N) {
        if (MARK[yr]) setTicker(yr + ' · ' + MARK[yr] + '  ' + (rr >= 0 ? '▲ +' : '▼ ') + rr.toFixed(1) + '%');
        else if (rr < 0) setTicker(yr + ' · ▼ ' + rr.toFixed(1) + '%. The snowball shrinks.');
        else if (rr > 50) setTicker(yr + ' · ▲ +' + rr.toFixed(1) + '%. Wet snow.');
        if (rr < 0) st.shake = Math.min(1.2, Math.abs(rr) / 30);
      }
    }
    if (hud.year) hud.year.textContent = st.s.year > LAST ? '2025' : st.t < 0 ? String(st.s.year) : String(Math.min(LAST, FIRST + Math.max(0, Math.min(N - 1, Math.floor(st.t)))));
    if (hud.val) hud.val.textContent = st.s.year > LAST ? 'Abel era' : '$1,000 → ' + money(1000 * m);
    st.shake = Math.max(0, st.shake - dt * 1.6);

    // shadows follow the ball
    keyLight.position.copy(ball.position).add(tmp.set(-22, 34, 26)); keyLight.target.position.copy(ball.position);

    if (st.phase === 'finish') {
      st.finishT += dt;
      if (!coins.userData.on && st.s.year <= LAST + 1) {
        burstCoins(ball.position, r); window.dispatchEvent(new Event('snowball-finish'));
        const fl = textSprite([(st.s.name ? st.s.name + '’s' : 'Your') + ' snowball', st.s.year > LAST ? 'The next letter is yours to read' : '$1,000 → ' + money(1000 * m)], { color: '#ffe3a1', big: 78, small: 70, scale: 9 + r });
        fl.position.copy(ball.position).add(tmp.set(0, r * 2 + 4.5, 0)); dynamic.add(fl);
        setTicker(st.s.year > LAST ? 'Welcome to the Abel era. Drag to look around.' : (st.s.name || 'Your') + (st.s.name ? '’s' : '') + ' $1,000 from ' + Math.max(st.s.year, FIRST) + ' became ' + money(1000 * m) + '. Drag to look around.', true);
      }
      if (st.finishT > 2.2 && !controls.enabled) { controls.enabled = true; controls.autoRotate = !reduce; controls.autoRotateSpeed = 0.6; st.phase = 'done'; }
    }
    if (st.phase === 'done') {
      st.finishT += dt;
      if (!st.mem && st.finishT > 6.5) { st.mem = true; setTicker('Warren E. Buffett, 1930\u20132026. Thank you for sixty years of letters.', true); }
    }
    // camera
    if (st.phase !== 'done') {
      const narrow = camera.aspect < 1;
      if (st.phase === 'intro') {
        lookGoal.copy(ball.position).add(tmp.set(0, 2.5, 0));
        camGoal.copy(ball.position).addScaledVector(sv, 13 - st.clock * 3).addScaledVector(tv, 4 - st.clock * 4).add(tmp.set(0, 5 + st.clock, 0));
      } else if (st.phase === 'run') {
        const back = (narrow ? 13 : 10) + r * 3.2, hgt = 4.2 + r * 1.6;
        camGoal.copy(ball.position).addScaledVector(tv, -back).add(tmp.set(0, hgt, 0)).addScaledVector(sv, Math.sin(time * 0.35) * 2.5);
        lookGoal.copy(ball.position).addScaledVector(tv, 9).add(tmp.set(0, 1, 0));
      } else {
        camGoal.copy(ball.position).addScaledVector(tv, -8 - r * 2).addScaledVector(sv, 18 + r * 3).add(tmp.set(0, 7 + r * 2, 0));
        lookGoal.copy(ball.position).addScaledVector(tv, 12).add(tmp.set(0, r + 4, 0));
      }
      const kk = reduce ? 1 : st.phase === 'run' ? 0.09 : 0.05;
      camera.position.lerp(camGoal, kk); controls.target.lerp(lookGoal, kk);
      if (st.shake > 0) camera.position.add(tmp.set((Math.random() - 0.5) * st.shake * 0.7, (Math.random() - 0.5) * st.shake * 0.7, 0));
    }
  }

  function draw() { if (composer) composer.render(); else renderer.render(scene, camera); }

  function init(stage, hudEls) {
    THREE = window.THREE; hud = hudEls || {};
    if (!THREE || !THREE.OrbitControls) return false;
    const small = Math.min(stage.clientWidth, window.innerWidth) < 600;
    renderer = new THREE.WebGLRenderer({ antialias: !small, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 1.75));
    renderer.shadowMap.enabled = !small; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x0e1420);
    stage.insertBefore(renderer.domElement, stage.firstChild);
    camera = new THREE.PerspectiveCamera(52, 1, 0.1, 2000);
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.07; controls.minDistance = 5; controls.maxDistance = 140; controls.maxPolarAngle = Math.PI * 0.49; controls.enabled = false;
    clock = new THREE.Clock();
    build();
    if (THREE.EffectComposer && THREE.UnrealBloomPass) {
      composer = new THREE.EffectComposer(renderer);
      composer.addPass(new THREE.RenderPass(scene, camera));
      bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.4, 0.8);
      composer.addPass(bloom);
    }
    const resize = () => {
      const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 1 ? 62 : 52; camera.updateProjectionMatrix();
      if (composer) { composer.setPixelRatio && composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
    };
    new ResizeObserver(resize).observe(stage); resize();
    api.ready = true; api.canvas = renderer.domElement;
    renderer.setAnimationLoop(frame);
    return true;
  }

  const api = { ready: false, canvas: null, init, play, skip, renderNow: () => draw() };
  window.SnowRun = api;
})();
