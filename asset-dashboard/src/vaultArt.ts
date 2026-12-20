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
  ['#eaa8b0', '#f0dada', '#e8a9b6', '#ebc3cd', '#ca7280'].forEach((c, i) =>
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
      '#a12d484b',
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
  for (let k = 0; k < 5; k++) rosette(324, 552, 267 - k * 49, 12 - k);
  rosette(119, 620, 88, 7);
  rosette(511, 640, 88, 9);
  rosette(598, 319, 153, 21);
  // An etched mountain landscape, moon and concentric contour lines.
  g.fillStyle = '#fff0cc';
  g.beginPath();
  g.arc(1224, 258, 24, 0, 7);
  g.fill();
  for (let k = 0; k < 6; k++) {
    const ridge = series(236, (i) => [
      810 + i * 2.94,
      316 +
        k * 71 -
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
    g.fillStyle = ['#deb0b6', '#c77688', '#bb6878', '#a4455b', '#93334e', '#71253a'][k];
    g.fill();
    // Engraved hatching follows the slopes, with a denser shadow on the lee side.
    for (let j = 0; j < 30; j++)
      line(
        ridge.map(([x, y], i) => [x, y + j * 3.2 + j * Math.sin(i * 0.093 + k) * 0.96]),
        j % 4 === 0 ? '#73123057' : '#ffeddb91',
        1.25,
      );
    for (let i = 2; i < ridge.length - 2; i++) {
      const [x, y] = ridge[i],
        slope = ridge[i + 2][1] - ridge[i - 2][1];
      line(
        series(16, (j) => [
          x + j * (0.44 + 0.86 * Math.cos(0.05 * i)) + 3 * Math.sin(0.4 * j + i * 0.12),
          y + 2 + j * 4.4,
        ]),
        slope > 0 ? '#6e173c80' : '#fcdbccb0',
        1.38,
      );
    }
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
  print('100', 77, 247, 244, '#89162d');
  for (let i = 0; i < 52; i++) {
    const x = 875 + rand() * 573,
      y = 606 + Math.sin(x / 64) * 44 + rand() * 78,
      h = 18 + rand() * 100;
    line(
      [
        [x, y],
        [x, y - h],
      ],
      '#601c33',
      2,
    );
    for (let j = 0; j < 9; j++) {
      const y0 = y - h + (j * h) / 12,
        w = 2 + j * 1.9;
      line(
        [
          [x - w, y0 + 8],
          [x, y0],
          [x + w, y0 + 8],
        ],
        '#631d33c7',
        3,
      );
    }
  }
  // A few foreground pines break up the repeating, finer mountain contours.
  for (const [x, y, h] of [
    [989, 644, 126],
    [1120, 626, 80],
    [1314, 678, 155],
    [1407, 656, 93],
  ]) {
    const trunk = series(29, (i) => [x + Math.sin(i * 0.24) * 9 + i * 0.42, y - (i * h) / 29]);
    line(trunk, '#5a122b', 6);
    for (let i = 9; i < 29; i += 3) {
      const [u, v] = trunk[i],
        dx = (i % 2 ? 1 : -1) * (40 + rand() * 30) * (1.24 - i / 42);
      line(
        [
          [u, v],
          [u + dx * 0.64, v - 6],
          [u + dx, v - 21],
        ],
        '#59122e',
        4,
      );
      for (let j = 0; j < 44; j++) {
        const X = u + dx + (rand() - 0.5) * 64,
          Y = v - 22 + rand() * 11 + Math.abs(X - u - dx) * 0.23;
        line(
          [
            [X, Y],
            [X + rand() * 12 - 6, Y - 4 - rand() * 8],
          ],
          '#551028cf',
          3.5,
        );
      }
    }
  }
  print('C A P I T A L    O B S E R V E R', 100, 691, 26, '#8c2137', 'serif');

  print('示意券  ·  非流通', 858, 677, 31, '#ffe1c5', 'serif');
  // Fine exposed cut edges with irregular gatherings and faint traces of ink.
  for (const top of [782, 902]) {
    g.fillStyle = '#d8b0b6';
    g.fillRect(0, top, 1536, 120);
    for (let i = 0; i < 110; i++) {
      const y = top + i,
        value = rand();
      line(
        series(50, (j) => [j * 32, y + Math.sin(i * 0.15 + j * 0.11) * 1.8 + rand() * 0.55]),
        value < (top === 782 ? 0.24 : 0.13)
          ? '#632134da'
          : value < (top === 782 ? 0.55 : 0.34)
            ? '#ae7080c9'
            : '#fff8f0e1',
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
      [0.96, '#5c333325'],
      [1, '#331223ca'],
    ] as const)
      d.addColorStop(t, c);
    g.fillStyle = d;
    g.fillRect(0, top, 1536, 120);
  }
  g.fillStyle = '#dedbd2';
  g.fillRect(0, 1030, 1536, 506);
  for (let i = 0; i < 140; i++) {
    const x = rand() * 1536;
    line(
      series(34, (j) => [x + 4 * Math.sin(j * 0.51 + i), 1040 + j * 14]),
      i % 2 ? '#686a7614' : '#fffffb2c',
      rand() * 8,
    );
  }
  for (let i = 0; i < 18000; i++) {
    const x = rand() * 1536,
      y = 1030 + rand() * 506;
    line(
      [
        [x, y],
        [x + rand() * 9 - 4, y + rand() * 10 - 5],
      ],
      rand() < 0.45 ? '#61574744' : '#fffefa9a',
      rand() * 1.5,
    );
  }
  for (const x of [157, 1334]) {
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
export function charcoal() {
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
      tone = grain[plank] * 3;
    for (let x = 0; x < size; x++) {
      const a = (x / size) * 6.283185,
        t =
          y +
          Math.sin(a * 2 + y * 0.018) * 5 +
          Math.sin(a * 4 + y * 0.008) * 2 +
          noise(x / 69 + plank * 100) * 1.65 +
          noise(x / 17 + y * 0.013) * 0.61 +
          Math.cos(a + y * 0.04) * 3;
      const ring = Math.sin(t * 0.39 + noise(t / 16) * 3 + noise(x / 128) * 0.6);
      const v =
        tone +
        noise(t * 0.0625) * 12 +
        noise(t * 0.34 + x * 0.0015) * 13 +
        noise(t * 1.19 + x * 0.003) * 28 +
        noise(t * 3.2 + x * 0.011) * 27 +
        ring * 3 +
        (rand() - 0.5) * 17 -
        (y % 512 === 0 ? 2 : 0);
      const i = (y * size + x) * 4;
      image.data[i] = 33 + v * 0.6;
      image.data[i + 1] = 40 + v * 0.62;
      image.data[i + 2] = 46 + v * 0.67;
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

export function studio() {
  const g = surface(512, 256);
  const d = g.createLinearGradient(0, 0, 0, 256);
  d.addColorStop(0, '#89919b');
  d.addColorStop(0.52, '#374654');
  d.addColorStop(0.7, '#121722');
  d.addColorStop(1, '#1a1616');
  g.fillStyle = d;
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#f3f8ff';
  for (let i = 0; i < 3; i++) g.fillRect(32 + i * 31, 51, 28, 76);
  g.fillStyle = '#dbefff';
  g.fillRect(231, 40, 26, 88);
  g.fillRect(331, 96, 109, 9);
  return g.canvas;
}
