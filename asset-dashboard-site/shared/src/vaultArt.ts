// Original engraving and timber, drawn locally. No banknote scans or remote images.
function surface(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d')!;
}
export function seed(n: number) {
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
export function paper() {
  const g = surface(1536, 1536),
    rand = seed(513);
  const grad = g.createLinearGradient(0, 0, 1450, 760);
  ['#e8878b', '#ffc9bb', '#eb8791', '#faceaf', '#d55267'].forEach((c, i) =>
    grad.addColorStop(i / 4, c),
  );
  g.fillStyle = grad;
  g.fillRect(0, 0, 1536, 1536);
  function line(points: number[][], color: string, size = 1) {
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x, y);
    g.strokeStyle = color;
    g.lineWidth = size;
    g.stroke();
  }
  const series = (n: number, fn: (i: number) => number[]) =>
    Array.from({ length: n }, (_, i) => fn(i));
  for (let i = 0; i < 210; i++)
    line(
      series(201, (j) => [
        j * 8,
        i * 4 + 18 * Math.sin(j * 0.14 + i * 0.12) + 6 * Math.cos(i * 0.07 - j * 0.32),
      ]),
      '#b2254c66',
      1.2,
    );
  for (let i = 0; i < 22; i++) {
    g.strokeStyle = i % 3 ? '#ae2e52' : '#fce3cd';
    g.lineWidth = i % 4 ? 1 : 4;
    g.strokeRect(20 + i * 1.9, 20 + i * 1.9, 1496 - i * 3.8, 728 - i * 3.8);
  }
  function rosette(x: number, y: number, r: number, n: number) {
    for (let i = 0; i < 68; i++)
      line(
        series(501, (j) => {
          const a = (j * Math.PI) / 250,
            d =
              r *
              (0.6 +
                i / 235 +
                0.09 * Math.cos(a * n + i * 0.18) +
                0.027 * Math.sin(a * 49 + i * 0.3));
          return [x + d * Math.cos(a), y + d * Math.sin(a)];
        }),
        i % 3 ? '#ac1f41a8' : '#fff4d9',
        1.75,
      );
  }
  rosette(1190, 350, 328, 17);
  rosette(298, 467, 226, 12);
  rosette(598, 319, 153, 21);
  // An etched mountain landscape, moon and concentric contour lines.
  g.fillStyle = '#fff0cc';
  g.beginPath();
  g.arc(1224, 258, 93, 0, 7);
  g.fill();
  for (let k = 0; k < 6; k++) {
    const ridge = series(236, (i) => [
      810 + i * 2.94,
      409 +
        k * 49 -
        107 * Math.sin(i * 0.022) ** 2 +
        40 * Math.cos(i * 0.037 + 3 * k) +
        22 * Math.sin(i * 0.096 + k) +
        12 * Math.sin(i * 0.26) +
        rand() * 11,
    ]);
    g.beginPath();
    ridge.forEach(([x, y]) => g.lineTo(x, y));
    g.lineTo(1501, 713);
    g.lineTo(810, 713);
    g.fillStyle = ['#df7981', '#ba5363', '#ea9192', '#bf394f', '#d84b63', '#a52747'][k];
    g.fill();
    for (let j = 0; j < 18; j++)
      line(
        ridge.map(([x, y]) => [x, y + j * 3]),
        '#ffdec575',
        1.2,
      );
  }
  const print = (
    s: string,
    x: number,
    y: number,
    size: number,
    color: string,
    font = 'Georgia',
  ) => {
    g.font = 'bold ' + size + 'px ' + font;
    g.fillStyle = color;
    g.fillText(s, x, y);
  };
  print('100', 82, 254, 244, '#fff0db');
  print('100', 77, 247, 244, '#aa1734');
  print('壹 佰', 157, 512, 111, '#9e183e', 'serif');
  print('资本观察', 480, 151, 71, '#9e1b39', 'serif');
  print('C A P I T A L    O B S E R V E R', 100, 691, 26, '#8c2137', 'serif');
  print('100', 1180, 688, 164, '#ffe8ce');
  print('示意券  ·  非流通', 858, 677, 31, '#ffe1c5', 'serif');
  // Fine exposed cut edges with irregular gatherings and faint traces of ink.
  for (const top of [782, 902]) {
    g.fillStyle = '#e5d4c6';
    g.fillRect(0, top, 1536, 120);
    for (let i = 0; i < 110; i++) {
      const y = top + i,
        value = rand();
      line(
        series(50, (j) => [j * 32, y + Math.sin(i * 0.15 + j * 0.11) * 1.8 + rand() * 0.55]),
        value < 0.16 ? '#89525a9a' : value < 0.4 ? '#b89681b0' : '#fff9eaec',
        0.65 + rand() * 0.65,
      );
      for (let j = 0; j < 8; j++) {
        g.fillStyle = rand() > 0.44 ? '#fff6df99' : '#a74b5966';
        g.fillRect(rand() * 1536, y, rand() * 405, 0.8);
      }
    }
    for (let k = 0; k < 4; k++) {
      const x = rand() * 1536,
        w = 28 + rand() * 200;
      const wash = g.createLinearGradient(x - w, 0, x + w, 0);
      wash.addColorStop(0, '#9b2a4000');
      wash.addColorStop(0.5, '#ae41552d');
      wash.addColorStop(1, '#9b2a4000');
      g.fillStyle = wash;
      g.fillRect(x - w, top, w * 2, 120);
    }
    const d = g.createLinearGradient(0, top + 4, 0, top + 111);
    for (const [t, c] of [
      [0, '#4e1e28b3'],
      [0.023, '#9f243774'],
      [0.07, '#e2abc500'],
      [0.37, '#f7e8d722'],
      [0.8, '#b88a660c'],
      [0.96, '#5c333343'],
      [1, '#331223ca'],
    ] as const)
      d.addColorStop(t, c);
    g.fillStyle = d;
    g.fillRect(0, top, 1536, 120);
  }
  // Warm cotton stock, engraved rules and a two-colour counting stamp on the wrapper.
  g.fillStyle = '#fffaed';
  g.fillRect(0, 1030, 1536, 506);
  for (const y of [1150, 1409]) {
    g.fillStyle = '#53778a';
    g.fillRect(0, y, 1536, 5);
    g.fillStyle = '#7b97a2';
    g.fillRect(0, y + 10, 1536, 2);
  }
  for (let i = 0; i < 27; i++) {
    line(
      series(241, (j) => [j * 6.4, 1280 + 88 * Math.sin(j * 0.2 + i * 0.2) * Math.sin(j * 0.047)]),
      '#7794a63d',
      1.6,
    );
  }
  print('10 000', 520, 1329, 137, '#425f72', 'Georgia');
  print('CAPITAL   /   100', 550, 1378, 29, '#627b8a', 'Arial');
  g.save();
  g.translate(1160, 1285);
  g.rotate(-0.08);
  g.strokeStyle = '#af4c47';
  g.lineWidth = 6;
  g.strokeRect(-82, -65, 164, 130);
  print('封  签', -65, 19, 53, '#af4c47', 'serif');
  g.restore();
  for (const x of [170, 1315]) {
    const d = g.createLinearGradient(x - 32, 0, x + 32, 0);
    d.addColorStop(0, '#83604500');
    d.addColorStop(0.44, '#7055363d');
    d.addColorStop(0.55, '#ffffff8a');
    d.addColorStop(1, '#83604500');
    g.fillStyle = d;
    g.fillRect(x - 32, 1100, 64, 342);
  }
  const pixels = g.getImageData(0, 0, 1536, 1536);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const n = (rand() - 0.5) * 32;
    for (let c = 0; c < 3; c++) pixels.data[i + c] += n;
  }
  g.putImageData(pixels, 0, 0);
  for (let i = 0; i < 14500; i++)
    ((g.fillStyle = i % 2 ? '#fff6da48' : '#97283232'),
      g.fillRect(rand() * 1536, rand() * 1536, rand() * 11, 0.7));
  return g.canvas;
}
export function walnut() {
  const size = 2048,
    g = surface(size, size),
    rand = seed(963),
    image = g.createImageData(size, size);
  const grain = Array.from({ length: 8192 }, () => rand() - 0.5);
  const noise = (t: number) => {
    const i = Math.floor(t);
    return grain[i & 8191] + (grain[(i + 1) & 8191] - grain[i & 8191]) * (t - i);
  };
  for (let y = 0; y < size; y++) {
    const plank = Math.floor(y / 512),
      tone = grain[plank] * 17;
    for (let x = 0; x < size; x++) {
      const a = (x / size) * 6.283185,
        t =
          y +
          Math.sin(a * 2 + y * 0.018) * 5 +
          Math.sin(a * 4 + y * 0.008) * 2 +
          noise(x / 69 + plank * 100) * 0.9 +
          Math.cos(a + y * 0.04) * 3;
      const ring = Math.sin(t * 0.39 + noise(t / 16) * 3 + noise(x / 128) * 0.6);
      const v =
        tone +
        noise(t * 0.0625) * 23 +
        noise(t * 0.34) * 10 +
        noise(t * 2) * 28 +
        noise(t * 4 + x * 0.004) * 15 +
        ring * 5 +
        (rand() - 0.5) * 11 -
        (y % 512 === 0 ? 19 : 0);
      const i = (y * size + x) * 4;
      image.data[i] = 83 + v * 0.7;
      image.data[i + 1] = 54 + v * 0.54;
      image.data[i + 2] = 44 + v * 0.43;
      image.data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return g.canvas;
}
export function ruler(height: number) {
  const g = surface(256, 2048);
  g.fillStyle = '#151c22e6';
  g.fillRect(0, 0, 256, 2048);
  g.fillStyle = '#fff1cb';
  g.font = '500 47px Arial';
  const step = height <= 4000 ? 100 : Math.ceil(height / 4000) * 100;
  for (let mm = 0; mm < height; mm += step) {
    const y = 2048 - (mm * 2048) / height,
      major = mm % (step * 5) === 0;
    g.fillRect(0, y - 3, major ? 82 : 34, major ? 5 : 3);
    if (major) g.fillText((mm / 1000).toFixed(1) + ' m', 95, Math.min(y + 16, 2023));
  }
  return g.canvas;
}

// A stitched writing surface. The diffuse falloff stays fixed to the desk as the camera moves.
export function hide() {
  const g = surface(2048, 1280),
    r = seed(489);
  const d = g.createLinearGradient(0, 0, 1740, 1240);
  d.addColorStop(0, '#425361');
  d.addColorStop(0.38, '#273845');
  d.addColorStop(0.8, '#1d2831');
  d.addColorStop(1, '#2c3a46');
  g.fillStyle = d;
  g.fillRect(0, 0, 2048, 1280);
  const pixels = g.getImageData(0, 0, 2048, 1280);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const n = (r() - 0.5) * 17;
    for (let j = 0; j < 3; j++) pixels.data[i + j] += n;
  }
  g.putImageData(pixels, 0, 0);
  for (const [gap, tone, w] of [
    [15, '#0a1119', 4],
    [18, '#82909d', 1.5],
    [31, '#9babb8', 2],
  ] as const) {
    g.beginPath();
    g.roundRect(gap, gap, 2048 - 2 * gap, 1280 - 2 * gap, 32 - gap * 0.5);
    g.lineWidth = w;
    g.strokeStyle = tone;
    if (gap === 31) g.setLineDash([9, 6]);
    g.stroke();
  }
  return g.canvas;
}

export function studio() {
  const g = surface(512, 256);
  const d = g.createLinearGradient(0, 0, 0, 256);
  d.addColorStop(0, '#98b3ce');
  d.addColorStop(0.52, '#374654');
  d.addColorStop(0.7, '#121722');
  d.addColorStop(1, '#1a1616');
  g.fillStyle = d;
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#fff6db';
  for (let i = 0; i < 3; i++) g.fillRect(32 + i * 31, 51, 28, 76);
  g.fillStyle = '#dbefff';
  g.fillRect(231, 40, 26, 88);
  g.fillRect(331, 96, 109, 9);
  return g.canvas;
}
