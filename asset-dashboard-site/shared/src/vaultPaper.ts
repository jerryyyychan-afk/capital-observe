import { windowLight } from './vaultDesk.ts';
import * as T from 'three';

// Atlas regions in pixels. Each bundle shares a single indexed mesh and one draw call.
export function bundleGeometry(leaves = false, coarse = false) {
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
  const xs = coarse
    ? [-1, -0.12, 0.12, 1]
    : [-1, -0.96, -0.81, -0.58, -0.31, -0.17, -0.12, 0, 0.12, 0.17, 0.31, 0.58, 0.81, 0.96, 1];
  const zs = [-1, -0.84, -0.47, 0, 0.42, 0.79, 1];
  const curl = (x: number, z: number) =>
    Math.pow(Math.abs(x), 3) * (0.64 + 0.34 * Math.cos(x * 4 + z * 3) + 0.13 * z * z);
  const crown = (x: number, z: number) => 4.93 + 0.05 * curl(x, z) - 0.39 * Math.exp(-x * x * 22);
  const edgeLight = (x: number) =>
    0.66 + 0.34 * Math.min(1, Math.max(0, (Math.abs(x) - 0.105) * 10));
  if (leaves) {
    // Only exposed bundles receive the separate cut sheets. A folded edge casts on the sheet below.
    for (let i = 1; i <= 3; i++) {
      grid(xs, zs, (x, z) => {
        const f = Math.max(0, Math.abs(x) - 0.16) / 0.84;
        const lift =
          (0.06 + f * f * (0.27 + 0.7 * curl(x, z) + 0.1 * Math.sin(12 * x + z * 4 + i * 0.24))) *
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
    const levels = coarse
      ? [0, 1]
      : [
          0, 0.034, 0.056, 0.08, 0.144, 0.175, 0.25, 0.283, 0.39, 0.412, 0.445, 0.54, 0.59, 0.7,
          0.72, 0.748, 0.8, 0.88, 0.91, 0.96, 1,
        ];
    const offset = levels.map((t) => 0.13 * Math.sin(t * 84) * Math.sin(t * 7));
    for (const side of [-1, 1]) {
      grid(
        xs,
        levels,
        (x, t) => {
          const ripple = Math.sin(t * 21 + x * 6) * Math.sin(t * Math.PI);
          return [
            x * 77.5,
            crown(x, side) * (1 - t) - 5 * t + ripple * 0.13,
            side * (38.5 + offset[levels.indexOf(t)] * (1 - Math.exp(-x * x * 34))),
            4 + (x + 1) * 764,
            787 + t * 106,
            edgeLight(x) * (0.95 + 0.05 * Math.cos(t * 33)),
          ];
        },
        side < 0,
      );
      grid(
        coarse ? [-1, 1] : [-1, -0.5, 0, 0.5, 1],
        levels,
        (z, t) => [
          side * (77.5 + offset[levels.indexOf(t)]),
          crown(side, z) * (1 - t) -
            5 * t +
            0.09 * Math.sin(t * 19 + z * 3) * Math.sin(t * Math.PI),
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
      [38.86, -5, 0],
      [-38, -5, 0],
      [-38.86, -5, 0],
      [-38.92, -4.52, 0.48],
      [-38.91, 0.21, 5.21],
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
      [38.91, 0.21, 91.79],
      [38.92, -4.52, 96.52],
      [38.86, -5, 97],
    ];
    grid(
      coarse ? [-0.98, 0.98] : [-1, -0.98, -0.86, -0.34, 0.36, 0.86, 0.98, 1],
      coarse ? [2, 7, 13, 18] : fold.map((_, i) => i),
      (x, i) => {
        let [z, y, v] = fold[i];
        const lift = 0.135 * Math.cos(4 * x + v * 0.22) + 0.04 * Math.sin(x * 8 - v * 0.42);
        if (Math.abs(z) < 38.2 && y > 0) y += lift;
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
export function finishPaper(material: T.MeshStandardMaterial, portrait: { value: boolean }) {
  material.vertexColors = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.portrait = portrait;
    const vary = 'varying vec3 vCash; varying float vSeed; varying vec3 vCut;\n';
    shader.vertexShader = vary + shader.vertexShader;
    shader.fragmentShader =
      'uniform bool portrait;\n' +
      windowLight +
      vary +
      `
    float hashPaper(vec2 p) {
      vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float fibres(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hashPaper(i),hashPaper(i+vec2(1,0)),f.x),
        mix(hashPaper(i+vec2(0,1)),hashPaper(i+1.),f.x),f.y)-.5;
    }
    ` +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      if(portrait){
        vec3 worldN=inverseTransformDirection(normal,viewMatrix);
        float beamPos=vCash.x-.73*vCash.y+.16*vCash.z;
        float sidelight=exp(-pow(abs(beamPos+1.)/52.,2.));
        float depthFall=smoothstep(110.,510.,-vCash.z);
        float side=1.-smoothstep(.2,.82,worldN.y);
        float key=.50+.99*sidelight;
        outgoingLight*=mix(vec3(.93,.86,.89),vec3(.16,.103,.084),side)*key;
        float stripe=exp(-abs(beamPos-14.)*.048);
        float edgeLight=exp(-abs(vCash.x+105.-vCash.y*.85)*.075);
        float grazing=pow(max(0.,worldN.z-.4*worldN.x),4.);
        float backRow=smoothstep(15.,90.,-vCash.z);
        float edge=max(0.,1.-abs(vCut.x)/77.5);
        outgoingLight+=diffuseColor.rgb*vec3(1.35,.52,.13)*side*
          (.021+.18*stripe+backRow*(.042+3.05*stripe+.76*edgeLight)*grazing)*(1.1-.4*edge);
        outgoingLight+=vec3(.002,.16,.156)*max(-worldN.x,0.)*smoothstep(70.,205.,-vCash.x)*side;
        outgoingLight*=1.-.88*depthFall;
        if(vMapUv.y>.5) outgoingLight*=vec3(.89,.75,.81);
        float corner=exp(-max(0.,77.5-abs(vCut.x))*.48-max(0.,38.5-abs(vCut.z))*.46);
        outgoingLight+=corner*stripe*vec3(2.1,.98,.13)*side;
        float crest=exp(-abs(vCash.x-84.+vCash.z*.21)*.017);
        outgoingLight+=diffuseColor.rgb*(1.-side)*vec3(1.34,.79,.39)*crest*backRow*(1.-depthFall);
        outgoingLight+=diffuseColor.rgb*(1.-side)*vec3(.48,.32,.13)*exp(-abs(vCash.x-.51*vCash.y+6.)*.034);
      }else outgoingLight*=min(1.21,windowLight(vCash));
      if(vMapUv.y<.3){
        vec2 band=vMapUv*vec2(94.,92.);
        float crease=fibres(band*vec2(.15,1.3)+vSeed);
        float pulp=fibres(band*3.7+vSeed);
        float edge=abs(vCut.x)/9.5;
        outgoingLight*=(1.19+.19*crease+.22*pulp+.09*sin(vSeed)+.24*smoothstep(.8,.98,edge))*(1.-.32*smoothstep(4.36,5.,abs(vCut.y))*smoothstep(38.3,38.9,abs(vCut.z)));
      }else if(vMapUv.y<.499){
        // Vary gathers of cut sheets independently of the recurring 100-note seam.
        float along=abs(vCut.z)>38.1?vCut.x:vCut.z;
        float layer=vCut.y+fibres(vec2(along*.018,vSeed))*.42;
        float resolve=1.-smoothstep(.15,1.4,fwidth(layer));
        float ridge=fibres(vec2(along*.017+vSeed,layer*1.38+vSeed));
        float fine=fibres(vec2(along*.052,layer*4.8+vSeed));
        float separation=smoothstep(4.36,5.,abs(vCut.y));
        float tint=fibres(vec2(along*.024+vSeed,layer*.47));
        outgoingLight*=vec3(1.,.94+.33*tint,.91+.26*tint)
        *(1.06+ridge*.58+fine*.35*resolve-.22*separation);
      }
      #include <opaque_fragment>`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vCut=position;
      // Match each loose sheet to its wrapper even though they use different draw lists.
      float phase=dot(instanceMatrix[3].xz,vec2(2.78,3.04));
      vSeed=fract(sin(phase+1.7)*1743.23)*321.;
      if(uv.y<.30){
        transformed.x+=1.29*sin(phase)+.014*position.z*cos(phase*3.);
        if(abs(position.z)>38.2) transformed.z+=sign(position.z)*(.14+.12*sin(phase+position.x*.47+position.y*.46));
        if(position.y>4.8) transformed.y+=.175+.1*sin(position.x*.58+phase+position.z*.24);
      }else{
        float freeEnd=smoothstep(13.,77.,abs(position.x));
        float bend=sin(phase+position.x*.076+position.z*.056);
        transformed.y+=freeEnd*(.15*bend+max(0.,position.y-5.)*.28*sin(phase+position.z*.032));
        if(uv.y<.499){
          float t=position.y;
          float jag=sin(2.76*t+vSeed+position.x*.027+position.z*.043)*smoothstep(0.,.56,5.-abs(t));
          transformed.x+=sign(position.x)*smoothstep(76.,77.,abs(position.x))*.39*jag;
          transformed.z+=sign(position.z)*smoothstep(37.,38.,abs(position.z))*freeEnd*.36*jag;
          vMapUv.x=.095+.81*uv.x+.084*sin(phase*1.372);
          vMapUv.y+=sin(phase+position.y*.17)*.0019;
          vBumpMapUv=vMapUv;
        }
      }
      vCash=(instanceMatrix*vec4(transformed,1.)).xyz;
      #endif`,
    );
  };
}
