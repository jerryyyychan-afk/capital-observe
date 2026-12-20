import * as T from 'three';

// Atlas regions in pixels. Each bundle shares a single indexed mesh and one draw call.
export function bundleGeometry(leaves = false) {
  const positions: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  type Point = [number, number, number, number, number, number];
  function grid(
    xs: number[],
    ys: number[],
    point: (u: number, v: number) => Point,
    reverse = false,
  ) {
    const row = xs.length;
    ys.forEach((y, j) =>
      xs.forEach((x, i) => {
        const [a, b, c, s, t, light] = point(x, y),
          n = positions.length / 3;
        positions.push(a, b, c);
        uv.push(s / 1536, 1 - t / 1536);
        colors.push(light, light, light);
        if (i && j) {
          const l = n - row - 1,
            r = n - row,
            k = n - 1;
          if (reverse) indices.push(l, r, k, k, r, n);
          else indices.push(l, k, r, k, n, r);
        }
      }),
    );
  }
  const xs = [
    -1, -0.96, -0.81, -0.58, -0.31, -0.17, -0.12, 0, 0.12, 0.17, 0.31, 0.58, 0.81, 0.96, 1,
  ];
  const zs = [-1, -0.84, -0.47, 0, 0.42, 0.79, 1];
  const curl = (x: number, z: number) =>
    Math.pow(Math.abs(x), 3) * (0.64 + 0.34 * Math.cos(x * 4 + z * 3) + 0.13 * z * z);
  const crown = (x: number, z: number) =>
    4.72 + 0.13 * Math.abs(x) + 0.15 * curl(x, z) - 0.12 * Math.exp(-x * x * 42);
  const edgeLight = (x: number) =>
    0.66 + 0.34 * Math.min(1, Math.max(0, (Math.abs(x) - 0.105) * 10));
  if (leaves) {
    // Only exposed bundles receive the separate cut sheets. A folded edge casts on the sheet below.
    for (let i = 1; i <= 3; i++) {
      grid(xs, zs, (x, z) => {
        const f = Math.max(0, Math.abs(x) - 0.16) / 0.84;
        const lift =
          (0.064 + f * f * (0.32 + 0.92 * curl(x, z) + 0.1 * Math.sin(12 * x + z * 4 + i * 0.24))) *
          i;
        return [
          x * (77.3 + 0.08 * i),
          crown(x, z) + lift,
          z * (38.34 + 0.09 * i) + x * 0.18 * (i - 2),
          3 + (x + 1) * 765,
          3 + (z + 1) * 381,
          edgeLight(x) * (i === 3 ? 1 : 0.5 + i * 0.1),
        ];
      });
    }
  } else {
    const levels = [0, 0.04, 0.11, 0.23, 0.39, 0.54, 0.68, 0.8, 0.91, 0.97, 1];
    const offset = [-0.08, 0.13, -0.09, 0.16, -0.12, 0.04, -0.08, 0.15, -0.09, 0.1, -0.1];
    for (const side of [-1, 1]) {
      grid(
        xs,
        levels,
        (x, t) => {
          const ripple = Math.sin(t * 21 + x * 6) * Math.sin(t * Math.PI);
          return [
            x * 77.5,
            crown(x, side) * (1 - t) - 5 * t + ripple * 0.44,
            side * (38.5 + offset[levels.indexOf(t)] * (1 - Math.exp(-x * x * 34))),
            4 + (x + 1) * 764,
            787 + t * 106,
            edgeLight(x) * (0.93 + 0.07 * Math.cos(t * 33)),
          ];
        },
        side < 0,
      );
      grid(
        [-1, -0.5, 0, 0.5, 1],
        levels,
        (z, t) => [
          side * (77.5 + offset[levels.indexOf(t)]),
          crown(side, z) * (1 - t) -
            5 * t +
            0.17 * Math.sin(t * 19 + z * 3) * Math.sin(t * Math.PI),
          z * 38.5,
          4 + (z + 1) * 764,
          906 + t * 106,
          0.98,
        ],
        side > 0,
      );
    }
    grid(xs, [-1, 0, 1], (x, z) => [
      x * 77.5,
      crown(x, z),
      z * 38.5,
      3 + (x + 1) * 765,
      3 + (z + 1) * 381,
      edgeLight(x),
    ]);
    grid(
      [-1, 1],
      [-1, 1],
      (x, z) => [x * 77.5, -5, z * 38.5, 3 + (x + 1) * 765, 3 + (z + 1) * 381, 0.68],
      true,
    );
    // A folded 19 mm paper strap follows both cut faces and presses into the top.
    const fold = [
      [-38.86, -5, 0],
      [-38.83, 4.24, 9.24],
      [-38.69, 4.72, 9.75],
      [-38.13, 5, 10.36],
      [-34, 5, 14.5],
      [-21, 5, 27.5],
      [0, 5, 48.5],
      [21, 5, 69.5],
      [34, 5, 82.5],
      [38.13, 5, 86.64],
      [38.69, 4.72, 87.25],
      [38.83, 4.24, 87.76],
      [38.86, -5, 97],
    ];
    grid(
      [-1, -0.98, -0.86, -0.34, 0.36, 0.86, 0.98, 1],
      fold.map((_, i) => i),
      (x, i) => {
        let [z, y, v] = fold[i];
        const lift = 0.09 * Math.cos(4 * x + v * 0.22) + 0.04 * Math.sin(x * 8 - v * 0.42);
        if (Math.abs(z) < 38.2) y += lift;
        else z += Math.sign(z) * lift;
        return [x * 9.5, y, z, 18 + v * 15, 1280 - x * 145, Math.abs(x) > 0.99 ? 0.62 : 1];
      },
    );
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Vary the fold registration without instantiating a material per strap.
export function finishPaper(material: T.MeshStandardMaterial) {
  material.vertexColors = true;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vCash;\n' + shader.vertexShader;
    shader.fragmentShader = 'varying vec3 vCash;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
 // Soft banks of light from a large window. The blue bounce remains on the shadow side.
 float q=vCash.x+.52*vCash.z+.30*vCash.y;
 float stripe=smoothstep(6.,94.,abs(q+112.));
 float daylight=.64+.48*(1.-smoothstep(0.,435.,abs(q+85.)));
 outgoingLight*=daylight*mix(vec3(.64,.72,.81),vec3(1.04,1.,.96),stripe);
 #include <opaque_fragment>`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
 #ifdef USE_INSTANCING
 vCash=(instanceMatrix*vec4(position,1.)).xyz;
 vec3 origin = instanceMatrix[3].xyz;
 float phase = dot(origin,vec3(.18,1.39,.73));
 if(uv.y<.30){
   // Keep partial bundles unnumbered by sampling the blank end of the strap.
   if(instanceMatrix[1].y<.999999){vMapUv.x=.17+.09*vMapUv.x;vBumpMapUv.x=vMapUv.x;}
   transformed.x+=2.05*sin(phase)+.031*position.z*cos(phase*3.);
 }else{
   float freeEnd=smoothstep(13.,77.,abs(position.x));
   transformed.y+=freeEnd*(.18*sin(phase+position.x*.14+position.z*.04)+max(0.,position.y-5.)*.39*sin(phase+position.z*.032));
 }
 #endif`,
    );
  };
}
