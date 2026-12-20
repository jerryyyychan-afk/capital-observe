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
  const g = surface(1536, 1024),
    rand = seed(513);
  const grad = g.createLinearGradient(0, 0, 1450, 760);
  ['#e8878b', '#ffc9bb', '#eb8791', '#faceaf', '#d55267'].forEach((c, i) =>
    grad.addColorStop(i / 4, c),
  );
  g.fillStyle = grad;
  g.fillRect(0, 0, 1536, 1024);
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
  // Long and short cut edges use different strips of the same atlas.
  for (let y = 784; y < 1024; y++) {
    const v = Math.floor(rand() * 35 + (y % 3 ? 0 : 35));
    g.fillStyle = 'rgb(' + (250 - v * 0.5) + ',' + (208 - v) + ',' + (186 - v * 0.77) + ')';
    g.fillRect(0, y, 1536, 1);
    for (let i = 0; i < 18; i++) {
      g.fillStyle = rand() > 0.5 ? '#fff3d436' : '#82153325';
      g.fillRect(rand() * 1536, y, rand() * 340, 1);
    }
  }
  for (const top of [784, 904]) {
    const d = g.createLinearGradient(0, top, 0, top + 112);
    d.addColorStop(0, '#681325a0');
    d.addColorStop(0.08, '#95112724');
    d.addColorStop(0.72, '#6e091811');
    d.addColorStop(1, '#541020be');
    g.fillStyle = d;
    g.fillRect(0, top, 1536, 112);
  }
  // Paper wrapper with pressed edges and a subtle registration mark.
  const band = g.createLinearGradient(655, 0, 881, 0);
  [
    '#51212500',
    '#6021259e',
    '#e1d5c6',
    '#fffff7',
    '#faf5ea',
    '#e2d5bf',
    '#52151888',
    '#52151800',
  ].forEach((color, i) => band.addColorStop([0, 0.05, 0.06, 0.11, 0.85, 0.94, 0.95, 1][i], color));
  g.fillStyle = band;
  g.fillRect(655, 0, 226, 900);
  for (const x of [685, 850]) {
    g.fillStyle = '#a47555';
    g.fillRect(x, 0, 2, 898);
  }
  g.save();
  g.translate(784, 573);
  g.rotate(-Math.PI / 2);
  print('10 000', 0, 0, 106, '#aa5249');
  g.restore();
  const pixels = g.getImageData(0, 0, 1536, 1024);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const n = (rand() - 0.5) * 32;
    for (let c = 0; c < 3; c++) pixels.data[i + c] += n;
  }
  g.putImageData(pixels, 0, 0);
  for (let i = 0; i < 4500; i++)
    ((g.fillStyle = i % 2 ? '#fff6da48' : '#97283232'),
      g.fillRect(rand() * 1536, rand() * 1024, rand() * 7, 1));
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
    const plank = Math.floor(y / 128),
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
        (y % 128 === 0 ? 19 : 0);
      const i = (y * size + x) * 4;
      image.data[i] = 106 + v;
      image.data[i + 1] = 67 + v * 0.78;
      image.data[i + 2] = 46 + v * 0.6;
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
