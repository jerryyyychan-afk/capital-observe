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
            0.21 * Math.sin(t * 19 + z * 3) * Math.sin(t * Math.PI),
          z * 38.5,
          4 + (z + 1) * 764,
          906 + t * 106,
          0.98,
        ],
        side > 0,
      );
    }
    grid(xs, coarse ? [-1, 1] : [-1, -0.5, 0, 0.5, 1], (x, z) => [
      x * 77.5,
      crown(x, z),
      z * 38.5,
      3 + (x + 1) * 765,
      3 + (z + 1) * 381,
      edgeLight(x),
    ]);
    grid(
      xs,
      coarse ? [-1, 1] : [-1, -0.5, 0, 0.5, 1],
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
    const vary =
      'varying float occlusion; varying vec3 vCash; varying float vSeed; varying vec3 vCut;\n';
    shader.vertexShader = 'attribute float covered;\n' + vary + shader.vertexShader;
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
        float depthFall=smoothstep(128.,554.,-vCash.z);
        float side=1.-smoothstep(.2,.82,worldN.y);
        float key=.62+.88*sidelight;
        outgoingLight*=mix(vec3(.93,.86,.89),vec3(.16,.103,.084),side)*key;
        float stripe=exp(-pow(abs(beamPos-23.)/46.,2.));
        float edgeLight=exp(-pow(abs(vCash.x+105.-vCash.y*.85)/29.,2.));
        // Scatter sidelight through the cut sheets without outlining the corners.
        float fibre=fibres(vec2(vCut.y*2.84+vSeed,(vCut.z+vCut.x)*.057));
        float grazing=pow(clamp(worldN.z-.46*worldN.x,0.,1.),2.3);
        float scatter=.77+.5*fibre+.08*sin(vSeed);
        float backRow=smoothstep(15.,90.,-vCash.z);
        float edge=max(0.,1.-abs(vCut.x)/77.5);
        outgoingLight+=diffuseColor.rgb*vec3(1.18,.81,.70)*side*
          (.055+.135*stripe+backRow*(.088+1.16*stripe+.27*edgeLight)*grazing)*(.99-.25*edge)*max(.17,scatter);
        outgoingLight+=vec3(.002,.16,.156)*max(-worldN.x,0.)*smoothstep(70.,205.,-vCash.x)*side;
        // Cool diffuse bounce keeps the far-left group legible under the window.
        outgoingLight+=diffuseColor.rgb*vec3(.069,.064,.08)*side*smoothstep(97.,268.,-vCash.x);
        outgoingLight*=1.-.91*depthFall;
        // Near the desk the paper receives less bounce from the room.
        outgoingLight*=1.-side*(.53*exp(-max(0.,vCash.y)/10.)+.25*exp(-max(0.,vCash.y)/1.8));
        if(vMapUv.y>.5) outgoingLight*=vec3(.89,.75,.81);
        outgoingLight*=1.-.18*smoothstep(4.25,5.,abs(vCut.y))*side;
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
        float layer=vCut.y+fibres(vec2(along*.031,vSeed))*.21+.074*sin(along*.084+vSeed);
        float resolve=1.-smoothstep(.15,1.4,fwidth(layer));
        float ridge=fibres(vec2(along*.026+vSeed,layer*2.12+vSeed));
        float fine=fibres(vec2(along*.064,layer*7.9+vSeed));
        float separation=smoothstep(4.36,5.,abs(vCut.y));
        // Several sheets form a visible lip. Resolve single fibres only at macro scale.
        float bunch=layer*1.65+vSeed;
        float bleed=fibres(vec2(along*.021+vSeed,bunch));
        float ink=smoothstep(-.19,.25,bleed+.52*ridge+.22*fine*resolve);
        float cut=1.-smoothstep(.09,.28+min(.32,fwidth(bunch)),abs(fract(bunch+ridge*.22)-.5));
        float tip=cut*smoothstep(-.16,.34,ridge+fine*resolve*.39);
        vec3 pulp=mix(vec3(1.07,1.23,1.28),vec3(.89,.33,.45),ink);
        float incident=dot(outgoingLight,vec3(.48,.38,.14));
        vec3 transmitted=vec3(1.,.72,.53)*incident*(.12+1.72*tip)*(1.-.77*ink);
        float wrap=exp(-pow(abs(vCash.x-.51*vCash.y+.22*vCash.z-22.)/31.,2.));
        vec3 backlight=vec3(1.,.51,.184)*wrap*(.08+2.17*tip)*incident;
        backlight*=1.-.74*smoothstep(.26,.72,incident);
        outgoingLight=outgoingLight*pulp*(.92+.5*ridge+.52*fine*resolve-.16*separation)+transmitted*.69+backlight;
      }else{
        // Shallow grazing light across intaglio ridges and the crease under the band.
        float paper=diffuseColor.g/max(.025,diffuseColor.r);
        float pigment=1.-smoothstep(.14,.67,paper);
        float relief=clamp(dFdx(pigment)*.7-dFdy(pigment)*.86,-.45,.45);
        float fleck=fibres(vCut.xz*4.1);
        float fold=abs(vCut.x-1.3*sin(vSeed)) - 9.5;
        float shadow=exp(-abs(fold)*.48)*smoothstep(4.,5.,vCut.y);
        float wash=exp(-pow(abs(vCut.x+.54*vCut.z-12.)/25.,2.));
        outgoingLight*=(.79+.58*wash-.33*pigment+.17*fleck+.36*relief)*(1.-.48*shadow);
        outgoingLight+=diffuseColor.rgb*vec3(.16,.098,.054)*max(0.,relief)*wash;
      }
      float underFold=smoothstep(4.0,4.95,vCut.y);
      // The upper surface is occluded. The exposed cuts still catch raking light.
      if(vMapUv.y<.499) underFold*=mix(.11,.98,smoothstep(.16,.72,abs(inverseTransformDirection(normal,viewMatrix).y)));
      outgoingLight*=1.-.95*occlusion*underFold;
      #include <opaque_fragment>`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vCut=position;
      occlusion=covered;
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
        float feather=sin(vSeed+position.y*2.51+position.z*.08+position.x*.026);
        transformed.y+=freeEnd*.21*sin(position.x*.096+position.z*.086+phase*.51);
        transformed.y+=freeEnd*(.28*bend+max(0.,position.y-5.)*.28*sin(phase+position.z*.032));
        if(uv.y<.499){
          float t=position.y;
          float jag=(feather+.45*sin(t*5.2+phase+position.x*.073))*smoothstep(0.,.56,5.-abs(t));
          transformed.x+=sign(position.x)*smoothstep(76.,77.,abs(position.x))*.41*jag;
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
