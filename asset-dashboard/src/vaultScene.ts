import { lens } from './vaultLens';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { paper, studio, ruler, seed } from './vaultArt';
import {
  studioCapacity,
  coverPiles,
  naturalPiles,
  groupPiles,
  layout,
  pile,
  type Display,
} from './vaultLayout';

import { bundleGeometry, finishPaper } from './vaultPaper';
import { writingDesk, windowShadows } from './vaultDesk';
type Tower = ReturnType<typeof layout>['towers'][number] & { dim: number; target: number };
const tau = Math.PI * 2,
  rad = Math.PI / 180;
export function mount(
  canvas: HTMLCanvasElement,
  initial: Display,
  select: (id: string) => void,
  welcome?: () => void,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.debug.onShaderError = () => canvas.dispatchEvent(new Event('vault-failed'));
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(25, 1, 4, 50000);
  const mobile = matchMedia('(max-width: 700px)'),
    reduced = matchMedia('(prefers-reduced-motion: reduce)');
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  scene.background = new T.Color(0x101419);
  scene.fog = new T.FogExp2(0x101419, 0.000055);
  let optics: ReturnType<typeof lens>;
  const strong = navigator.hardwareConcurrency >= 8;
  let low = false,
    high = false,
    frameLimit = 0,
    slow = 0,
    autoReduced = false;
  function quality(keep: boolean) {
    if (!keep) {
      autoReduced = false;
      slow = 0;
    }
    low = config.quality === '性能优先' || (config.quality !== '高' && autoReduced);
    high = !low && (config.quality === '高' || !mobile.matches || strong);
    if (high && !optics) optics = lens(renderer, cam);
    if (!high && optics) {
      optics.dispose();
      optics = undefined;
    }
    frameLimit = mobile.matches || low ? 30 : 0;
    const resolution = low ? 768 : high && !mobile.matches ? 1536 : 1024;
    if (shadow.mapSize.x !== resolution) {
      shadow.dispose();
      shadow.map = null;
      shadow.mapPass = null;
      shadow.mapSize.setScalar(resolution);
    }

    renderer.shadowMap.needsUpdate = true;
    resize();
  }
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
  // Shared studio lighting is independent of the composition and the number of groups.
  const portrait = { value: false };
  const desk = writingDesk(scene, tex, portrait);
  const env = tex(studio());
  env.mapping = T.EquirectangularReflectionMapping;
  scene.environment = env;
  scene.environmentIntensity = 0.38;
  const sun = new T.DirectionalLight(0xf1f6ff, 2.05);
  sun.position.set(-1456, 1300, -312);
  sun.castShadow = true;
  const shadow = sun.shadow;
  shadow.mapSize.setScalar(mobile.matches ? 1024 : 1536);

  shadow.intensity = 0.93;
  shadow.bias = -0.00018;
  shadow.normalBias = 0.39;
  Object.assign(shadow.camera, {
    left: -880,
    right: 880,
    top: 880,
    bottom: -880,
    near: 5,
    far: 3500,
  });
  shadow.camera.updateProjectionMatrix();
  const ambient = new T.HemisphereLight(0xe2ebff, 0xaab4bf, 0.6);
  scene.add(sun, ambient);
  const fill = new T.DirectionalLight(0xdce9ff, 0.28);
  fill.position.set(360, 390, 650);
  scene.add(fill);
  const rim = new T.DirectionalLight(0xcadff1, 0.78);
  rim.position.set(330, 270, -850);
  scene.add(rim);
  const props = new T.Group();
  scene.add(props);
  function contact(parent: T.Object3D, w: number, d: number, x: number, z: number, round = false) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d')!;
    g.filter = 'blur(14px)';
    g.fillStyle = '#030509ec';
    g.beginPath();
    if (round) g.ellipse(128, 64, 99, 49, 0, 0, tau);
    else g.roundRect(18, 14, 220, 100, 10);
    g.fill();
    g.filter = 'blur(3px)';
    g.fillStyle = '#030409d6';
    g.beginPath();
    if (round) g.ellipse(128, 64, 90, 45, 0, 0, tau);
    else g.roundRect(32, 21, 192, 86, 6);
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
  const cup = new T.Group();
  props.add(cup);
  cup.position.set(865, 0, -786);
  const ceramic = mat(0x454953, 0.34),
    coffee = mat(0x110d0d, 0.13);
  const profile = [
    [0, 0],
    [30, 0],
    [36, 0.5],
    [40, 4],
    [42, 10],
    [43, 37],
    [44, 82],
    [43.8, 85],
    [43.1, 86.2],
    [41, 86.3],
    [40, 85.6],
    [39.6, 83],
    [39, 38],
    [38, 14],
    [36, 9],
    [0, 9],
  ];
  add(
    cup,
    new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      80,
    ),
    ceramic,
  );
  add(cup, new T.TorusGeometry(42.05, 1.24, 12, 80), mat(0xa4a8ae, 0.23), 0, 85.8).rotation.x =
    Math.PI / 2;
  const handle = new T.CatmullRomCurve3(
    [
      [42, 66],
      [57, 70],
      [69, 64],
      [72, 49],
      [67, 33],
      [52, 23],
      [41, 22],
    ].map(([x, y]) => new T.Vector3(x, y, 0)),
  );
  add(cup, new T.TubeGeometry(handle, 42, 4.9, 16, false), ceramic);
  cup.rotation.y = -0.44;
  cup.scale.setScalar(1.085);
  add(cup, new T.CylinderGeometry(39.7, 39.7, 1.2, 80), coffee, 0, 75);
  add(cup, new T.TorusGeometry(39, 0.72, 10, 80), mat(0x674638, 0.36), 0, 75.6).rotation.x =
    Math.PI / 2;
  contact(cup, 121, 121, 0, 0, true);
  const phone = new T.Group();
  props.add(phone);

  phone.rotation.y = 0.12;
  const metal = mat(0xb3bcc7, 0.23, 0.82),
    back = mat(0x3d424d, 0.34, 0.32),
    glassLens = mat(0x090f1d, 0.09, 0.56);
  function shell(w: number, d: number, h: number, r: number, m: T.Material, y: number) {
    const x = w / 2,
      z = d / 2,
      path = new T.Shape();
    path.moveTo(-x + r, -z);
    path.lineTo(x - r, -z);
    path.quadraticCurveTo(x, -z, x, -z + r);
    path.lineTo(x, z - r);
    path.quadraticCurveTo(x, z, x - r, z);
    path.lineTo(-x + r, z);
    path.quadraticCurveTo(-x, z, -x, z - r);
    path.lineTo(-x, -z + r);
    path.quadraticCurveTo(-x, -z, -x + r, -z);
    const edge = Math.min(0.72, h / 3);
    const o = add(
      phone,
      new T.ExtrudeGeometry(path, {
        depth: h - 2 * edge,
        bevelSize: edge,
        bevelThickness: edge,
        bevelSegments: 4,
      }),
      m,
      0,
      y + edge,
    );
    o.rotation.x = -Math.PI / 2;
    return o;
  }
  shell(151, 73, 7.6, 11, metal, 0);
  shell(150, 72, 1.2, 11, back, 7.6);
  const module = shell(32, 18, 1.8, 8, back, 8.8);
  module.position.set(-50, 9.15, 21);
  function disc(r: number, h: number, x: number, y: number, m: T.Material) {
    add(phone, new T.CylinderGeometry(r, r, h, 48), m, x, y, 21);
  }
  disc(8, 2, -56, 11, metal);
  disc(7.2, 1, -56, 12, glassLens);
  disc(4, 0.8, -56, 12.2, mat(0x060913, 0.17));
  disc(2.6, 0.7, -41, 10.6, mat(0xd7d4c8, 0.28));
  add(phone, new RoundedBoxGeometry(23, 2.2, 1.5, 2, 0.55), metal, 21, 4, 37.4);
  contact(phone, 193, 97, 0, 0);
  const brass = metal;
  const column = new T.Group();
  scene.add(column);
  const door = mat(0x263541),
    trim = mat(0x425463);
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
  note.bumpScale = 0.145;
  finishPaper(note, portrait);
  windowShadows(note);
  [ceramic, coffee, back, metal].forEach(windowShadows);
  const geo = bundleGeometry(),
    lite = bundleGeometry(false, true);
  geos.add(lite);
  const pageGeo = bundleGeometry(true);
  geos.add(pageGeo);
  // Contact occlusion on buried paper faces, including the turned-over strap.
  const covered = new T.InstancedBufferAttribute(new Float32Array(15000), 1);
  for (const g of [geo, lite]) g.setAttribute('covered', covered);
  pageGeo.setAttribute('covered', new T.InstancedBufferAttribute(new Float32Array(600), 1));
  const leaves = new T.InstancedMesh(pageGeo, note, 600);
  leaves.frustumCulled = false;
  leaves.receiveShadow = true;
  scene.add(leaves);
  // One translucent volume per occupied target slot. The top rim and thin
  // paper lips indicate remaining height without drawing a wire cage.
  const glass = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
    varying vec3 pos;
    varying float height;
    varying vec3 n;
    void main(){
      pos=position;
      height=length(instanceMatrix[1].xyz);
      n=normal;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    varying vec3 pos;
    varying float height;
    varying vec3 n;
    void main(){
      float fromTop=(.5-pos.y)*height;
      float boundary=min(77.5-abs(pos.x),38.5-abs(pos.z));
      float top=step(.5,n.y);
      float rim=mix(fromTop,boundary,top);
      float lip=1.-smoothstep(0.,max(.62,1.3*fwidth(rim)),rim);
      float paper=1.-smoothstep(0.,max(.46,fwidth(fromTop)),abs(mod(fromTop+5.,10.)-5.));
      float band=1.-smoothstep(9.,9.65,abs(pos.x));
      float alpha=.035+.068*top+.061*paper*(1.-top)+band*.092+.28*lip;
      gl_FragColor=vec4(mix(vec3(.126,.38,.36),vec3(.46,.87,.76),lip+band*.2),alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const glassGeo = new T.BoxGeometry(155, 1, 77);
  [geo, glassGeo].forEach((g) => geos.add(g));
  [note, glass].forEach((m) => mats.add(m));
  const ao = contact(scene, 211, 118, 0, 0);
  scene.remove(ao);
  let cash = new T.InstancedMesh(geo, note, 512);
  cash.castShadow = cash.receiveShadow = true;
  cash.frustumCulled = false;
  const future = new T.InstancedMesh(glassGeo, glass, Math.max(20, studioCapacity));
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
  // Track the framing of the card independently of the fullscreen viewport. A
  // resize preserves the horizontal field and reveals more room above and below.
  let cardAspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
  let narrow = canvas.clientWidth <= 650;
  const homeTilt = () => (narrow ? 20 : 14) * rad;
  const tableYaw = -0.235;
  const tablePitch = () => (narrow ? 29 : 19) * rad;
  let memory: { yaw: number; pitch: number; zoom: number } | undefined;
  let yaw = initial.cover ? 0 : tableYaw,
    pitch = initial.cover ? homeTilt() : tablePitch(),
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
  let duration = 620;
  // Lift only actual top bundles. Keep the original instance and its top leaves together.
  const drops = new Map<number, { delay: number; distance: number; tilt: number }>();
  let arrival = 0;
  if (initial.cover && welcome && !reduced.matches) {
    const slots = coverPiles(initial.parts[0].amount);

    const eligible = slots.flatMap((p, i) =>
      i < 6 && p.height >= 10 && p.height % 10 === 0 ? [i] : [],
    );
    const count = Math.min(eligible.length, 3 + Math.floor(Math.random() * 3));
    for (let j = 0; j < count; j++) {
      const slot = eligible.splice(Math.floor(Math.random() * eligible.length), 1)[0];
      drops.set(slot, {
        delay: j * 165,
        distance: Math.max(
          100,
          (canvas.clientWidth <= 650 ? 382 : 197) +
            0.15 * slots[slot].z -
            slots[slot].height +
            Math.random() * 36,
        ),
        tilt: (Math.random() - 0.5) * 0.31,
      });
    }
  }
  let elapsed = 0;
  function update(next: Display) {
    if (!next.cover || config.parts[0]?.amount !== next.parts[0]?.amount) drops.clear();
    const reconfigure = next.quality !== config.quality || !to.length;
    const rearrange =
      next.natural !== config.natural ||
      next.single !== config.single ||
      next.parts.length !== config.parts.length;
    duration = rearrange ? 890 : next.focus !== config.focus ? 710 : 620;
    if (rearrange && !next.cover && !reduced.matches)
      canvas.animate([{ opacity: 0.78 }, { opacity: 1 }], { duration: 350 });

    const reset = next.single !== config.single || next.cover !== config.cover;
    if (reset) {
      if (config.cover) memory = { yaw: dyaw, pitch: dpitch, zoom: dzoom };
      dyaw = next.single ? 0.13 : tableYaw;
      dpitch = next.single ? 10 * rad : tablePitch();
      dzoom = 1;
    }
    const changed = next.focus !== config.focus || rearrange;
    if (changed) dzoom = 1;
    if (next.cover && !config.cover) {
      yaw = dyaw = memory?.yaw ?? 0;
      pitch = dpitch = memory?.pitch ?? homeTilt();
      zoom = dzoom = memory?.zoom ?? 1;
    }
    if (reset) dist = 0;
    const hero = !next.single;
    if (hero !== portrait.value) {
      portrait.value = hero;
      scene.environmentIntensity = hero ? 0.22 : 0.38;
      ambient.intensity = hero ? 0.26 : 0.6;
      sun.color.set(hero ? 0xffdbb0 : 0xf1f6ff);
      sun.intensity = hero ? 3.7 : 2.05;
      if (hero) sun.position.set(1670, 1230, 180);
      else sun.position.set(-1456, 1300, -312);
      rim.color.set(hero ? 0x38ffee : 0xcadff1);
      rim.intensity = hero ? 0.42 : 0.78;
      if (hero) rim.position.set(-810, 140, -400);
      else rim.position.set(330, 270, -850);
      fill.intensity = hero ? 0.125 : 0.28;
      dist = 0;
    }
    config = next;
    if (reconfigure) quality(false);
    plan = layout(next);

    column.visible = next.single && next.props !== false;
    props.visible = !next.single && next.parts.length === 1 && next.props !== false;
    cup.position.set(-1050, 0, -420);
    phone.position.set(next.cover ? 381 : 540, 0, next.cover ? 155 : 336);
    if (next.natural && !next.single && next.parts.length === 1) {
      plan.height = Math.max(
        ...(next.cover || next.goal ? coverPiles : naturalPiles)(
          Math.max(next.parts[0].amount, next.goal),
        ).map((p) => p.height),
      );
    }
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
    cash.geometry = low || need > 1250 ? lite : geo;
    let idx = 0,
      exposed = 0,
      empty = 0,
      shadowIndex = 0;
    for (const t of live) {
      const natural = config.natural && live.length === 1 && !config.single;
      const capacity = t.cols * t.rows;
      const distribute = config.cover || t.target ? coverPiles : naturalPiles;
      const piles = natural
        ? distribute(t.amount)
        : live.length > 1
          ? groupPiles(t.amount)
          : undefined;
      const targets = natural && t.target ? distribute(t.target) : undefined;
      const sin = Math.sin(t.yaw),
        cos = Math.cos(t.yaw);
      const support =
        config.cover && piles && piles[9].height <= 30 && piles[0].height <= 45
          ? piles[9].height
          : 0;
      const overhang = 62;
      if (support && piles) {
        piles[9].x = -Math.sin(piles[0].yaw) * overhang;
        piles[9].z = piles[0].z - Math.cos(piles[0].yaw) * overhang;
      }
      for (let i = 0; i < (piles?.length ?? capacity); i++) {
        const slot = piles?.[i];
        const x = slot
            ? t.x + slot.x * cos + slot.z * sin
            : t.x + ((i % t.cols) - (t.cols - 1) / 2) * 159,
          z = slot
            ? t.z + slot.z * cos - slot.x * sin
            : t.z + (Math.floor(i / t.cols) - (t.rows - 1) / 2) * 81,
          angle = (slot?.yaw ?? 0) + t.yaw,
          h = slot?.height ?? pile(t.amount, i, capacity),
          goal = targets?.[i].height ?? pile(t.target, i, capacity);
        if (h > 0) {
          if (!shadows[shadowIndex]) {
            const copy = ao.clone();
            scene.add(copy);
            shadows.push(copy);
          }
          const shade = shadows[shadowIndex++];
          shade.visible = true;
          shade.position.set(x, 0.06, z);
          shade.rotation.z = angle;
        }
        const rnd = seed(38131 + i * 317);
        for (let y = 0; y < h && idx < cash.instanceMatrix.count; y += 10) {
          const thick = Math.min(10, h - y);
          temp.position.set(x + (rnd() - 0.5) * 1.75, y + thick / 2, z + (rnd() - 0.5) * 1.6);
          temp.rotation.set(0, angle + (rnd() - 0.5) * 0.021, 0, 'YXZ');
          // Rest the front bundle across the low support behind it, pivoting around
          // the near edge. Tall balances retain flat stacks for stability.
          if (support && i === 0) {
            const tilt = Math.atan(support / overhang);
            const localY = y + thick / 2;
            const forward = 38.5 * (1 - Math.cos(tilt)) + localY * Math.sin(tilt);
            temp.rotation.x = tilt;
            temp.position.y = localY * Math.cos(tilt) + 38.5 * Math.sin(tilt);
            temp.position.x += Math.sin(angle) * forward;
            temp.position.z += Math.cos(angle) * forward;
          }
          const fall = y + 10 >= h ? drops.get(i) : undefined;
          if (fall) {
            const phase = T.MathUtils.clamp((elapsed - fall.delay) / 744, 0, 1);
            const lift = 1 - phase * phase;
            temp.position.y += fall.distance * lift;
            temp.rotation.z = fall.tilt * lift;
            temp.rotation.y += fall.tilt * lift * 0.58;
          }
          temp.scale.set(1, thick / 10, 1);
          temp.updateMatrix();
          cash.setMatrixAt(idx, temp.matrix);
          const gapAbove = y + 20 >= h ? drops.get(i) : undefined;
          covered.setX(
            idx,
            y + 10 >= h
              ? 0
              : gapAbove
                ? T.MathUtils.smoothstep(elapsed - gapAbove.delay, 650, 744)
                : 1,
          );
          const brightness =
            (0.94 + rnd() * 0.08) *
            t.dim *
            (0.51 + 0.49 * Math.min(1, (y + 11) / Math.min(h, 140)));
          cash.setColorAt(
            idx,
            color.setRGB(
              brightness,
              brightness * (0.97 + rnd() * 0.06),
              brightness * (0.97 + rnd() * 0.06),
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
          temp.rotation.set(0, angle, 0);
          temp.scale.set(1, goal - h, 1);
          temp.updateMatrix();
          future.setMatrixAt(empty++, temp.matrix);
        }
      }
    }
    for (let i = shadowIndex; i < shadows.length; i++) shadows[i].visible = false;
    leaves.count = exposed;
    leaves.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    covered.clearUpdateRanges();
    covered.addUpdateRange(0, idx);
    covered.needsUpdate = idx > 0;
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
    if (
      last &&
      time - last > 45 &&
      time - last < 220 &&
      (!config.quality || config.quality === '自动') &&
      !autoReduced
    ) {
      if (++slow > 12) {
        autoReduced = true;
        quality(true);
        dirty = true;
      }
    } else if (time - last < 32) slow = Math.max(0, slow - 1);
    if (frameLimit && dt < 31 && !reduced.matches) {
      invalidate();
      return;
    }
    last = time;
    const f = reduced.matches
      ? 1
      : 1 - Math.pow(1 - T.MathUtils.clamp((time - start) / duration, 0, 1), 3);
    if (drops.size) {
      elapsed = arrival && !reduced.matches ? time - arrival : arrival ? Infinity : 0;
      if (elapsed >= 744 + (drops.size - 1) * 165) drops.clear();
      dirty = true;
    }
    if (dirty || f < 1) {
      build(f);
      renderer.shadowMap.needsUpdate = true;
      dirty = f < 1;
    }
    let moving = f < 1 || drops.size > 0;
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
    const height = fixed
      ? (config.frameHeight ?? (config.parts.length > 1 ? 345 : 160))
      : (focused?.height ?? plan.height);
    const tabletop = !config.single && config.parts.length === 1;
    const natural = tabletop && config.natural;
    const aspect = cam.aspect;
    const compact = T.MathUtils.smoothstep(aspect, 0.58, 1.25);
    const referenceHeight = config.cover
      ? (config.frameHeight ?? (config.fixed ? 340 : height))
      : fixed
        ? 340
        : height;
    // Let the group fill the frame, with room below for controls. Focus uses
    // the selected group's own bounds, and playback keeps the same scale.
    const span = natural
      ? Math.max(545 / aspect, referenceHeight * 1.07 + 298)
      : Math.max(
          300,
          (w * 1.01 + d * 0.21) / aspect,
          (d * 0.34 + w * 0.068 + Math.max(80, height) * 0.98) * 1.34,
        );
    const coverNarrow = narrow;
    const extraHeight = Math.max(0, referenceHeight - 150);
    const coverSpan = Math.max(215 + extraHeight * 1.52, (coverNarrow ? 365 : 630) / cardAspect);
    const fit = config.cover
      ? coverSpan / (2 * Math.tan((cam.fov * rad) / 2))
      : config.single
        ? Math.max(metric * 3.25, 4600 / aspect)
        : span / (2 * Math.tan((cam.fov * rad) / 2));
    const y = config.cover
      ? 38 + extraHeight * 0.37
      : config.single
        ? metric * 0.48
        : natural
          ? referenceHeight * (0.47 - 0.045 * compact)
          : height * (focused || fixed ? 0.44 : 0.33);
    const center = config.cover ? 0 : config.single ? 407 : natural ? 12 : 0,
      z = focused?.z ?? (natural && !config.cover ? -122 : 0);
    const minDist = config.single
      ? 460
      : Math.max(300, (Math.max(0, (focused?.height ?? plan.height) - y) + 28) / Math.sin(pitch));
    const target = config.cover ? fit : Math.max(minDist, fit / zoom);
    const far = Math.max(50000, Math.ceil((target * 4) / 10000) * 10000);
    if (far !== cam.far) {
      cam.far = far;
      cam.updateProjectionMatrix();
    }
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
    // Clear the deep rows when orbiting behind the arrangement at table level.
    const behind = config.cover ? T.MathUtils.smoothstep(-Math.cos(yaw), 0.12, 0.63) : 0;
    const clearance = Math.asin(T.MathUtils.clamp((plan.height + 32 - ty) / dist, 0, 0.94));
    const elevation = T.MathUtils.lerp(pitch, Math.max(pitch, clearance), behind);
    cam.position.set(
      tx + dist * Math.sin(yaw) * Math.cos(elevation),
      ty + dist * Math.sin(elevation),
      tz + dist * Math.cos(yaw) * Math.cos(elevation),
    );
    cam.lookAt(tx, ty, tz);
    if (config.cover) {
      cam.zoom = (zoom * aspect) / cardAspect;
      cam.setViewOffset(
        aspect,
        1,
        coverNarrow
          ? 0
          : -aspect * (0.173 + 0.045 * (1 - T.MathUtils.smoothstep(cardAspect, 2.25, 3.14))),
        coverNarrow ? (-0.165 * aspect) / cardAspect : 0,
        aspect,
        1,
      );
    } else if (!config.single) {
      cam.zoom = 1;
      cam.setViewOffset(
        aspect,
        1,
        -aspect * 0.062 * compact,
        natural ? 0.025 : 0.053 + 0.045 * (1 - compact),
        aspect,
        1,
      );
    } else if (cam.view?.enabled) {
      cam.zoom = 1;
      cam.clearViewOffset();
    }
    if (optics && !config.single) optics.draw(scene, dist, zoom, portrait.value);
    else renderer.render(scene, cam);
    if (welcome) {
      if (config.cover && !reduced.matches) welcome();
      welcome = undefined;
      arrival = performance.now();
    }
    if (moving) invalidate();
  }
  const pointers = new Map<number, T.Vector2>();
  const ray = new T.Raycaster();
  let pendingHit: number | undefined;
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
  const clampZoom = (n: number) =>
    T.MathUtils.clamp(n, config.cover ? 0.68 : 0.5, config.cover ? 2.85 : config.single ? 3 : 3.8);
  function rotate(dx: number, dy: number) {
    const step = config.cover ? 0.004 : 0.007;
    dyaw -= dx * step;
    dpitch = T.MathUtils.clamp(
      dpitch + dy * (config.cover ? 0.003 : 0.005),
      config.single ? 0.035 : config.cover ? 0.125 : 0.24,
      config.single ? 0.63 : 1.39,
    );
  }
  on('pointerdown', (e) => {
    if (e.button !== 0) return;
    clearTimeout(pendingHit);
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
      rotate(dx, dy);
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

    if (canvas.closest('.wv-cover')) return;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      cam,
    );
    const hit = ray.intersectObject(cash, false)[0]?.instanceId;
    const id = hit == null ? '' : ids[hit];
    // Wait for a second tap before opening a sheet over the reset gesture.
    pendingHit = window.setTimeout(() => {
      if (!canvas.closest('.wv-cover')) select(id);
    }, 340);
  });
  on('wheel', (e) => {
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1);
    const next = clampZoom(dzoom * Math.exp(-delta * (e.ctrlKey ? 0.009 : 0.00165)));
    if (next === dzoom && !e.ctrlKey && canvas.closest('.wv-cover')) return;
    e.preventDefault();
    dzoom = next;
    invalidate();
  });
  function reset() {
    clearTimeout(pendingHit);
    dyaw = config.cover ? 0 : config.single ? 0.13 : tableYaw;
    dpitch = config.cover ? homeTilt() : config.single ? 10 * rad : tablePitch();
    dzoom = 1;
    invalidate();
  }
  on('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '+' || e.key === '=') dzoom = clampZoom(dzoom * 1.15);
    else if (e.key === '-') dzoom = clampZoom(dzoom / 1.15);
    else if (e.key === '0' || e.key === 'Home') reset();
    else if (e.key === 'ArrowLeft') rotate(-26, 0);
    else if (e.key === 'ArrowRight') rotate(26, 0);
    else if (e.key === 'ArrowUp') rotate(0, 26);
    else if (e.key === 'ArrowDown') rotate(0, -26);
    else return;
    e.preventDefault();
    invalidate();
  });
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
    if (canvas.closest('.wv-cover')) {
      const home = homeTilt();
      narrow = w <= 650;
      cardAspect = w / h;
      if (config.cover && Math.abs(dpitch - home) < 0.001) dpitch = homeTilt();
    }
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    renderer.setPixelRatio(
      Math.min(
        low ? 1 : Math.max(1.65, devicePixelRatio),
        high ? 2 : 1.4,
        Math.sqrt((low ? 790000 : 1900000) / (w * h)),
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
  mobile.addEventListener('change', () => quality(false), { signal: ctl.signal });
  update(initial);
  resize();
  return {
    update: (next: Display) => {
      dirty = true;
      update(next);
    },
    inspect() {
      dyaw = config.cover ? -0.14 : -0.72;
      dpitch = config.cover ? 0.72 : 0.54;
      dzoom = 2.25;
      invalidate();
    },
    reset,
    dispose() {
      dead = true;
      clearTimeout(pendingHit);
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
