import { lens } from './vaultLens';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { paper, studio, ruler, seed } from './vaultArt';
import { layout, pile, type Display } from './vaultLayout';

import { bundleGeometry, finishPaper } from './vaultPaper';
import { writingDesk } from './vaultDesk';
type Tower = ReturnType<typeof layout>['towers'][number] & { dim: number; target: number };
const tau = Math.PI * 2,
  rad = Math.PI / 180;
export function mount(canvas: HTMLCanvasElement, initial: Display, select: (id: string) => void) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance',
  });
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(34, 1, 4, 50000);
  const mobile = matchMedia('(max-width: 700px)'),
    reduced = matchMedia('(prefers-reduced-motion: reduce)');
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.VSMShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  scene.background = new T.Color(0x111b26);
  scene.fog = new T.FogExp2(0x101e2c, 0.000084);
  const optics = mobile.matches ? undefined : lens(renderer, cam);
  const maps = new Set<T.Texture>(),
    mats = new Set<T.Material>(),
    geos = new Set<T.BufferGeometry>();
  function tex(c: HTMLCanvasElement) {
    const m = new T.CanvasTexture(c);
    m.colorSpace = T.SRGBColorSpace;
    m.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    maps.add(m);
    return m;
  }
  function mat(color: number, roughness = 0.56, metalness = 0) {
    return new T.MeshStandardMaterial({ color, roughness, metalness });
  }
  function add<G extends T.BufferGeometry, M extends T.Material>(
    parent: T.Object3D,
    g: G,
    m: M,
    x = 0,
    y = 0,
    z = 0,
  ) {
    geos.add(g);
    mats.add(m);
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  }
  const desk = writingDesk(scene, tex);
  const env = tex(studio());
  env.mapping = T.EquirectangularReflectionMapping;
  scene.environment = env;
  scene.environmentIntensity = 0.54;
  const sun = new T.DirectionalLight(0xffe9ce, 2.53);
  sun.position.set(-960, 1370, -680);
  sun.castShadow = true;
  const shadow = sun.shadow;
  shadow.mapSize.setScalar(mobile.matches ? 768 : 1536);
  shadow.blurSamples = 10;
  shadow.radius = mobile.matches ? 5 : 11;
  shadow.intensity = 0.93;
  shadow.bias = -0.00018;
  shadow.normalBias = 0.45;
  Object.assign(shadow.camera, {
    left: -880,
    right: 880,
    top: 880,
    bottom: -880,
    near: 5,
    far: 3500,
  });
  shadow.camera.updateProjectionMatrix();
  scene.add(sun, new T.HemisphereLight(0xfff4e9, 0xb19582, 0.64));
  const fill = new T.DirectionalLight(0xc4dfff, 0.52);
  fill.position.set(360, 390, 650);
  scene.add(fill);
  const rim = new T.DirectionalLight(0xb3e2ff, 1.12);
  rim.position.set(330, 270, -850);
  scene.add(rim);
  const props = new T.Group();
  scene.add(props);
  function contact(parent: T.Object3D, w: number, d: number, x: number, z: number, round = false) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d')!;
    g.filter = 'blur(12px)';
    g.fillStyle = '#030509ee';
    g.beginPath();
    if (round) g.ellipse(128, 64, 99, 49, 0, 0, tau);
    else g.roundRect(18, 14, 220, 100, 10);
    g.fill();
    const o = add(
      parent,
      new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false }),
      x,
      0.16,
      z,
    );
    o.rotation.x = -Math.PI / 2;
    o.castShadow = false;
    return o;
  }
  // A stoneware espresso cup, glazed lip, coffee and saucer. 132 mm diameter.
  const cup = new T.Group();
  props.add(cup);
  cup.position.set(-473, -4, 72);
  const ceramic = mat(0x344854, 0.19);
  const lathe = (profile: number[][], m: T.MeshStandardMaterial) =>
    add(
      cup,
      new T.LatheGeometry(
        profile.map(([x, y]) => new T.Vector2(x, y)),
        64,
      ),
      m,
    );
  lathe(
    [
      [0, 0],
      [38, 0],
      [62, 6],
      [66, 9],
      [66, 11],
      [62, 11],
      [38, 6],
      [0, 6],
    ],
    ceramic,
  );
  lathe(
    [
      [0, 6],
      [22, 6],
      [24, 7],
      [27, 12],
      [32, 28],
      [36, 62],
      [35.5, 64],
      [33, 64],
      [32, 61],
      [28, 28],
      [21, 12],
      [0, 12],
    ],
    ceramic,
  );
  add(cup, new T.TorusGeometry(16, 4.3, 12, 42), ceramic, -39, 40, 0).scale.y = 1.15;
  add(cup, new T.CylinderGeometry(31, 31, 1, 64), mat(0x231307, 0.08), 0, 53);
  add(cup, new T.TorusGeometry(30, 1.3, 10, 60), mat(0xb66532), 0, 53).rotation.x = Math.PI / 2;
  add(cup, new T.TorusGeometry(34.48, 0.86, 10, 72), mat(0xe7c497, 0.2, 0.54), 0, 63.8).rotation.x =
    Math.PI / 2;
  contact(cup, 164, 162, 0, 0, true);
  const pen = new T.Group();
  props.add(pen);
  pen.position.set(465, 1.7, 32);
  pen.rotation.set(Math.PI / 2, 0, -0.34);
  const brass = mat(0xd3a25a, 0.22, 0.48),
    onyx = mat(0x202127, 0.26, 0.32);
  for (const [r1, r2, h, y, m] of [
    [5, 5, 112, 0, onyx],
    [5.6, 5.6, 30, 48, onyx],
    [5.7, 5.7, 3, 32, brass],
    [5.7, 5.7, 2, 63, brass],
    [5, 0.8, 17, -64, brass],
    [5.2, 5.2, 2, -55, brass],
  ] as const)
    add(pen, new T.CylinderGeometry(r1, r2, h, 32), m, 0, y);
  add(pen, new RoundedBoxGeometry(3, 33, 2, 2, 0.8), brass, 0, 44, -6);
  const penShade = contact(props, 25, 158, 465, 32);
  penShade.position.y = -3.85;
  penShade.rotation.z = 0.34;
  const column = new T.Group();
  scene.add(column);
  const door = mat(0x564238),
    trim = mat(0x816452);
  add(column, new RoundedBoxGeometry(900, 2000, 45, 1, 3), door, 780, 1000, -100);
  for (const h of [510, 1460])
    add(column, new RoundedBoxGeometry(690, 815, 26, 2, 10), trim, 780, h, -70);
  for (const x of [305, 1255]) add(column, new T.BoxGeometry(50, 2060, 96), trim, x, 1030, -100);
  add(column, new T.BoxGeometry(1000, 60, 96), trim, 780, 2030, -100);
  add(column, new T.SphereGeometry(29, 20, 12), brass, 409, 970, -28);
  const scaleMat = new T.MeshBasicMaterial({ transparent: true, side: T.DoubleSide });
  const scale = add(column, new T.PlaneGeometry(1, 1), scaleMat, -275);
  scale.castShadow = false;
  const bank = tex(paper()),
    note = mat(0xffffff, 0.81);
  note.map = bank;
  note.bumpMap = bank;
  note.bumpScale = 0.32;
  finishPaper(note);
  const geo = bundleGeometry();
  const pageGeo = bundleGeometry(true);
  geos.add(pageGeo);
  const leaves = new T.InstancedMesh(pageGeo, note, 600);
  leaves.frustumCulled = false;
  leaves.receiveShadow = true;
  scene.add(leaves);
  const glass = new T.MeshBasicMaterial({
    color: 0xb7e6eb,
    transparent: true,
    opacity: 0.065,
    depthWrite: false,
    side: T.FrontSide,
  });
  const glassGeo = new T.BoxGeometry(155, 1, 77);
  const edgeMat = new T.LineBasicMaterial({
    color: 0xd0eeee,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const edges = new T.EdgesGeometry(glassGeo);
  [edges, geo, glassGeo].forEach((g) => geos.add(g));
  [note, glass, edgeMat].forEach((m) => mats.add(m));
  const outlines: T.LineSegments[] = [];
  const ao = contact(scene, 211, 118, 0, 0);
  scene.remove(ao);
  let cash = new T.InstancedMesh(geo, note, 512);
  cash.castShadow = cash.receiveShadow = true;
  cash.frustumCulled = false;
  const future = new T.InstancedMesh(glassGeo, glass, 20);
  future.frustumCulled = false;
  scene.add(cash, future);
  const shadows: T.Mesh[] = [],
    ids: string[] = [],
    temp = new T.Object3D(),
    color = new T.Color();
  let config = initial,
    plan = layout(initial),
    from: Tower[] = [],
    to: Tower[] = [],
    live: Tower[] = [],
    start = 0;
  let yaw = 0.31,
    pitch = 35 * rad,
    zoom = 1,
    dyaw = yaw,
    dpitch = pitch,
    dzoom = zoom,
    dist = 0,
    tx = 0,
    ty = 0,
    tz = 0,
    metric = 0;
  let visible = false,
    frame = 0,
    dead = false,
    last = 0;
  function invalidate() {
    if (!dead && visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
  }
  function update(next: Display) {
    const reset = next.single !== config.single;
    if (reset) {
      dyaw = next.single ? 0.13 : 0.31;
      dpitch = (next.single ? 10 : 35) * rad;
      dzoom = 1;
    }
    const changed = next.focus !== config.focus || next.parts.length !== config.parts.length;
    if (changed) dzoom = 1;
    config = next;
    plan = layout(next);
    desk.resize(next.single, plan.width, plan.depth + (plan.focus ? 760 : 0));
    column.visible = next.single;
    props.visible = !next.single && next.parts.length === 1;
    const mh = Math.max(2200, Math.ceil(plan.height / 500) * 500 + 100);
    if (next.single && metric !== mh) {
      metric = mh;
      if (scaleMat.map) {
        maps.delete(scaleMat.map);
        scaleMat.map.dispose();
      }
      scaleMat.map = tex(ruler(mh));
      scaleMat.needsUpdate = true;
      scale.scale.set(290, mh, 1);
      scale.position.y = mh / 2;
    }
    to = plan.towers.map((t) => {
      const chosen = t.id === next.focus;
      return {
        ...t,
        target: next.goal,
        x: chosen && plan.focus && next.parts.length > 1 ? 0 : t.x,
        z: next.parts.length > 1 && plan.focus ? (chosen ? plan.depth / 2 + 104 : t.z - 245) : t.z,
        dim: plan.focus && !chosen ? 0.36 : 1,
      };
    });
    from = to.map((t) => live.find((o) => o.id === t.id && o.cols === t.cols) ?? t);
    start = performance.now();
    invalidate();
  }
  function build(f: number) {
    live = to.map((t, i) => {
      const o = from[i],
        mix = (a: number, b: number) => a + (b - a) * f;
      return {
        ...t,
        x: mix(o.x, t.x),
        z: mix(o.z, t.z),
        amount: Math.round(mix(o.amount, t.amount)),
        dim: mix(o.dim, t.dim),
      };
    });
    const need = live.reduce((n, t) => n + Math.ceil(t.amount / 1e6), 0);
    if (need > cash.instanceMatrix.count) {
      scene.remove(cash);
      cash.dispose();
      cash = new T.InstancedMesh(geo, note, Math.min(15000, need + 128));
      cash.castShadow = cash.receiveShadow = true;
      cash.frustumCulled = false;
      scene.add(cash);
    }
    let idx = 0,
      exposed = 0,
      empty = 0,
      shadowIndex = 0;
    for (const t of live) {
      const capacity = t.cols * t.rows;
      for (let i = 0; i < capacity; i++) {
        const x = t.x + ((i % t.cols) - (t.cols - 1) / 2) * 159,
          z = t.z + (Math.floor(i / t.cols) - (t.rows - 1) / 2) * 81;
        const h = pile(t.amount, i, capacity),
          goal = pile(t.target, i, capacity);
        if (h > 0) {
          if (!shadows[shadowIndex]) {
            const copy = ao.clone();
            scene.add(copy);
            shadows.push(copy);
          }
          const shade = shadows[shadowIndex++];
          shade.visible = true;
          shade.position.set(x, 0.12, z);
        }
        const rnd = seed(38131 + i * 317);
        for (let y = 0; y < h && idx < cash.instanceMatrix.count; y += 10) {
          const thick = Math.min(10, h - y);
          temp.position.set(x + (rnd() - 0.5) * 1.75, y + thick / 2, z + (rnd() - 0.5) * 1.6);
          temp.rotation.y = (rnd() - 0.5) * 0.024;
          temp.scale.set(1, thick / 10, 1);
          temp.updateMatrix();
          cash.setMatrixAt(idx, temp.matrix);
          const brightness =
            (0.81 + rnd() * 0.22) * t.dim * (0.46 + 0.54 * Math.min(1, (y + 12) / 96));
          cash.setColorAt(
            idx,
            color.setRGB(
              brightness,
              brightness * (0.9 + rnd() * 0.14),
              brightness * (0.93 + rnd() * 0.1),
            ),
          );
          if (y + 10 >= h && exposed < leaves.instanceMatrix.count) {
            leaves.setMatrixAt(exposed, temp.matrix);
            leaves.setColorAt(exposed++, color);
          }
          ids[idx++] = t.id;
        }
        if (goal > h) {
          temp.position.set(x, (h + goal) / 2, z);
          temp.rotation.y = 0;
          temp.scale.set(1, goal - h, 1);
          temp.updateMatrix();
          future.setMatrixAt(empty, temp.matrix);
          if (!outlines[empty]) {
            const lines = new T.LineSegments(edges, edgeMat);
            outlines.push(lines);
            scene.add(lines);
          }
          const lines = outlines[empty++];
          lines.visible = true;
          lines.position.copy(temp.position);
          lines.scale.copy(temp.scale);
        }
      }
    }
    for (let i = shadowIndex; i < shadows.length; i++) shadows[i].visible = false;
    for (let i = empty; i < outlines.length; i++) outlines[i].visible = false;
    leaves.count = exposed;
    leaves.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    cash.count = idx;
    cash.instanceMatrix.needsUpdate = true;
    cash.boundingSphere = null;
    if (cash.instanceColor) cash.instanceColor.needsUpdate = true;
    future.count = empty;
    future.instanceMatrix.needsUpdate = true;
  }
  let dirty = true;
  function draw(time: number) {
    frame = 0;
    if (dead || !visible || document.hidden) return;
    const dt = Math.min(55, time - last);
    if (mobile.matches && dt < 31 && !reduced.matches) {
      invalidate();
      return;
    }
    last = time;
    const f = reduced.matches
      ? 1
      : 1 - Math.pow(1 - T.MathUtils.clamp((time - start) / 620, 0, 1), 3);
    if (dirty || f < 1) {
      build(f);
      renderer.shadowMap.needsUpdate = true;
      dirty = f < 1;
    }
    let moving = f < 1;
    function ease(a: number, b: number, e = 0.02) {
      if (reduced.matches || Math.abs(b - a) < e) return b;
      moving = true;
      return a + (b - a) * (1 - Math.exp(-dt / 76));
    }
    yaw = ease(yaw, dyaw, 0.0003);
    pitch = ease(pitch, dpitch, 0.0003);
    zoom = ease(zoom, dzoom, 0.0005);
    const focused =
      plan.focus && config.parts.length > 1 ? to.find((t) => t.id === config.focus) : undefined;
    const fixed = config.fixed || config.lock;
    const w = focused && !fixed ? 355 : plan.width,
      d = focused && !fixed ? 255 : plan.depth;
    const height = fixed ? 160 : (focused?.height ?? plan.height);
    const tabletop = !config.single && config.parts.length === 1;
    const fit = config.single
      ? Math.max(metric * 2.04, 3200 / cam.aspect)
      : Math.max(
          tabletop ? Math.max(1410, 2010 / cam.aspect) : 200,
          ((w * 0.93 + d * 0.5) * 2.23) / cam.aspect,
          (d * 0.52 + w * 0.27 + Math.max(100, height) * 0.79) * 2.42,
        );
    const y = config.single
      ? metric * 0.48
      : tabletop
        ? Math.max(-48, height * 0.55 - 104) +
          Math.min(1, Math.max(0, zoom - 1)) * Math.min(130, 55 + height * 0.64)
        : height * 0.45;
    const occupied = tabletop ? Math.min(20, Math.ceil(config.parts[0].amount / 1e6)) : 0;
    const shift = occupied && occupied < 20 ? T.MathUtils.smoothstep(zoom, 1, 2) : 0;
    const center = config.single ? 407 : (Math.min(4, occupied) - 4) * 79.5 * shift,
      z = focused?.z ?? (Math.ceil(occupied / 4) - 5) * 40.5 * shift;
    const minDist = config.single
      ? 460
      : Math.max(300, (Math.max(0, (focused?.height ?? plan.height) - y) + 28) / Math.sin(pitch));
    const target = Math.max(minDist, fit / zoom);
    if (!dist) {
      dist = target;
      ty = y;
      tz = z;
      tx = center;
    }
    dist = ease(dist, target);
    ty = ease(ty, y);
    tx = ease(tx, center);
    tz = ease(tz, z);
    cam.position.set(
      tx + dist * Math.sin(yaw) * Math.cos(pitch),
      ty + dist * Math.sin(pitch),
      tz + dist * Math.cos(yaw) * Math.cos(pitch),
    );
    cam.lookAt(tx, ty, tz);
    if (optics && tabletop && !mobile.matches) optics.draw(scene, dist, zoom);
    else renderer.render(scene, cam);
    if (moving) invalidate();
  }
  const pointers = new Map<number, T.Vector2>();
  const ray = new T.Raycaster();
  let origin = new T.Vector2(),
    drag = false,
    lastTap = 0,
    tapPoint = new T.Vector2();
  const ctl = new AbortController();
  function on<K extends keyof HTMLElementEventMap>(
    event: K,
    fn: (ev: HTMLElementEventMap[K]) => void,
  ) {
    canvas.addEventListener(event, fn, { signal: ctl.signal, passive: false });
  }
  function gap() {
    const [a, b] = [...pointers.values()];
    return b ? a.distanceTo(b) : 0;
  }
  const clampZoom = (n: number) => T.MathUtils.clamp(n, 0.5, config.single ? 3 : 3.8);
  on('pointerdown', (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    origin = new T.Vector2(e.clientX, e.clientY);
    pointers.set(e.pointerId, origin.clone());
    drag = pointers.size > 1;
  });
  on('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y,
      old = gap();
    p.set(e.clientX, e.clientY);
    if (old) {
      dzoom = clampZoom((dzoom * gap()) / old);
      drag = true;
    } else if (drag || p.distanceTo(origin) > 3) {
      drag = true;
      dyaw -= dx * 0.007;
      dpitch = T.MathUtils.clamp(
        dpitch + dy * 0.005,
        config.single ? 0.035 : 0.24,
        config.single ? 0.63 : 1.39,
      );
    }
    invalidate();
  });
  on('pointercancel', (e) => pointers.delete(e.pointerId));
  on('pointerup', (e) => {
    pointers.delete(e.pointerId);
    if (drag) return;
    if (e.pointerType === 'touch') {
      if (lastTap && e.timeStamp - lastTap < 340 && tapPoint.distanceTo(origin) < 28) {
        lastTap = 0;
        reset();
        return;
      }
      lastTap = e.timeStamp;
      tapPoint.copy(origin);
    }
    if (config.parts.length < 2) return;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      cam,
    );
    const hit = ray.intersectObject(cash, false)[0]?.instanceId;
    select(hit == null ? '' : ids[hit]);
  });
  on('wheel', (e) => {
    e.preventDefault();
    dzoom = clampZoom(dzoom * Math.exp(-e.deltaY * 0.0015));
    invalidate();
  });
  function reset() {
    dyaw = config.single ? 0.13 : 0.31;
    dpitch = (config.single ? 10 : 35) * rad;
    dzoom = 1;
    invalidate();
  }
  on('dblclick', reset);
  canvas.addEventListener(
    'webglcontextlost',
    () => canvas.dispatchEvent(new Event('vault-failed')),
    { signal: ctl.signal },
  );
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    renderer.setPixelRatio(
      Math.min(
        Math.max(1.25, devicePixelRatio),
        mobile.matches ? 1.4 : 1.7,
        Math.sqrt(1900000 / (w * h)),
      ),
    );
    renderer.setSize(w, h, false);
    invalidate();
  }
  const obs = new ResizeObserver(resize);
  obs.observe(canvas);
  const vis = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    invalidate();
  });
  vis.observe(canvas);
  document.addEventListener('visibilitychange', invalidate, { signal: ctl.signal });
  update(initial);
  resize();
  return {
    update: (next: Display) => {
      dirty = true;
      update(next);
    },
    inspect() {
      dyaw = 0.54;
      dpitch = 0.435;
      dzoom = 2.68;
      invalidate();
    },
    reset,
    dispose() {
      dead = true;
      ctl.abort();
      cancelAnimationFrame(frame);
      obs.disconnect();
      vis.disconnect();
      cash.dispose();
      future.dispose();
      leaves.dispose();
      desk.dispose();
      maps.forEach((x) => x.dispose());
      geos.forEach((x) => x.dispose());
      mats.forEach((x) => x.dispose());
      shadow.dispose();
      optics?.dispose();
      scene.clear();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
