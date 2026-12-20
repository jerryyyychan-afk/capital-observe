import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { hide, walnut } from './vaultArt';
import { DESK } from './vaultLayout';

// The pad is at y=0, shared with the base plane for the bundles and the contact shadows.
export function writingDesk(scene: T.Scene, tex: (c: HTMLCanvasElement) => T.Texture) {
  const group = new T.Group();
  scene.add(group);
  const ink = new T.MeshStandardMaterial({ color: 0x1b2530, metalness: 0.48, roughness: 0.36 });
  const nickel = new T.MeshStandardMaterial({ color: 0x9bafbf, metalness: 0.74, roughness: 0.28 });
  const wood = tex(walnut()),
    leather = tex(hide());
  const timber = new T.MeshStandardMaterial({
    map: wood,
    bumpMap: wood,
    bumpScale: 0.16,
    roughness: 0.46,
  });
  const pad = new T.MeshStandardMaterial({
    map: leather,
    bumpMap: leather,
    bumpScale: 0.4,
    roughness: 0.6,
  });
  for (const m of [pad, timber]) {
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
   vec2 p=vMapUv-.5;
   float q=p.x+.39*p.y;
   float light=.53+.47*(1.-smoothstep(.04,.58,abs(q+.1)));
   light*=.69+.31*smoothstep(.0,.075,abs(q+.38));
   light*=.79+.21*smoothstep(.0,.12,abs(p.y-.24*p.x-.26));
   diffuseColor.rgb*=light;`,
      );
    };
  }
  const box = (
    w: number,
    h: number,
    d: number,
    r: number,
    m: T.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const o = new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), m);
    o.position.set(x, y, z);
    o.receiveShadow = true;
    group.add(o);
    return o;
  };
  const { width: w, depth: d } = DESK;
  box(w, 37, d, 9, timber, 0, -22.5, 0);
  box(w - 10, 2.4, d - 10, 1, nickel, 0, -41, 0);
  box(w - 28, 16, d - 28, 5, ink, 0, -50, 0);
  box(w - 156, 80, d - 102, 6, timber, 0, -97, 0);
  for (const side of [-1, 1]) {
    box((w - 172) / 2, 67, 9, 4, timber, (side * (w - 162)) / 4, -95, d / 2 - 50);
    box(116, 5, 11, 2, nickel, (side * (w - 162)) / 4, -86, d / 2 - 42);
    for (const back of [-1, 1]) {
      box(50, 680, 53, 6, ink, side * (w / 2 - 68), -397, back * (d / 2 - 74));
      box(51, 6, 54, 2, nickel, side * (w / 2 - 68), -124, back * (d / 2 - 74));
    }
  }
  // Rounded rectangular leather mat, inset enough to leave the walnut edge exposed.
  const pw = 800,
    pd = 500;
  const shape = new T.Shape();
  const x = pw / 2,
    z = pd / 2,
    r = 16;
  shape.moveTo(-x + r, -z);
  shape.lineTo(x - r, -z);
  shape.quadraticCurveTo(x, -z, x, -z + r);
  shape.lineTo(x, z - r);
  shape.quadraticCurveTo(x, z, x - r, z);
  shape.lineTo(-x + r, z);
  shape.quadraticCurveTo(-x, z, -x, z - r);
  shape.lineTo(-x, -z + r);
  shape.quadraticCurveTo(-x, -z, -x + r, -z);
  const skin = new T.ExtrudeGeometry(shape, {
    depth: 3.2,
    bevelSize: 0.8,
    bevelThickness: 0.8,
    bevelSegments: 3,
  });
  const { uv, position: p } = skin.attributes;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / pw, 0.5 + p.getY(i) / pd);
  const mat = new T.Mesh(skin, pad);
  mat.rotation.x = -Math.PI / 2;
  mat.position.y = -4;
  mat.receiveShadow = mat.castShadow = true;
  group.add(mat);
  const room = new T.Mesh(
    new T.PlaneGeometry(50000, 50000),
    new T.ShaderMaterial({
      vertexShader: `varying vec2 v;void main(){ v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;void main(){
    float bloom=exp(-length((v-vec2(-900.,1150.))/1250.));
    vec2 shadow=abs(v-vec2(285.,-220.))-vec2(504.,270.);
    float pool=smoothstep(12.,460.,length(max(shadow,vec2(0.))));
    pool*=smoothstep(18.,235.,length(abs(v)-vec2(492.,246.)));
    float shade=1.-.37*smoothstep(.12,1.,abs(sin((v.x+.47*v.y)*.0026)));
    gl_FragColor=vec4(vec3(.0015,.003,.005)+pool*shade*(vec3(.002,.005,.009)+bloom*vec3(.048,.094,.146)),1.);
    #include <colorspace_fragment>
  }`,
    }),
  );
  room.rotation.x = -Math.PI / 2;
  scene.add(room);
  return {
    resize(single: boolean, width: number, depth: number) {
      group.visible = !single;
      group.scale.set(Math.max(1, (width + 52) / pw), 1, Math.max(1, (depth + 48) / pd));
      room.position.y = single ? -0.1 : -738;
    },
    dispose() {
      group.traverse((o) => {
        if (o instanceof T.Mesh) o.geometry.dispose();
      });
      for (const m of [ink, nickel, timber, pad, room.material]) m.dispose();
      room.geometry.dispose();
    },
  };
}
