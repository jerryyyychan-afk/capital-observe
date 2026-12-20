import * as T from 'three';
import { charcoal } from './vaultArt.ts';

// Project the same window onto every surface along the key light in world space.
export const windowLight = `
float windowLight(vec3 p){
 vec2 floorPoint=p.xz+vec2(1.12,.24)*p.y;
 float u=dot(floorPoint,vec2(.9,-.435));
 float v=dot(floorPoint,vec2(.435,.9));
 float beams=(1.-smoothstep(8.,82.,abs(floorPoint.x-590.)))+
 .8*(1.-smoothstep(6.,76.,abs(floorPoint.x-757.)))+
 .67*(1.-smoothstep(8.,72.,abs(floorPoint.x-924.)));
 return .66+.35*(1.-smoothstep(-150.,420.,u))+
 2.24*beams*(1.-smoothstep(-390.,-50.,v));
}`;
export function writingDesk(scene: T.Scene, tex: (c: HTMLCanvasElement) => T.Texture) {
  const wood = tex(charcoal());
  wood.wrapS = wood.wrapT = T.MirroredRepeatWrapping;
  wood.repeat.set(460, 1080);
  wood.center.set(0.5, 0.5);
  wood.rotation = -1.37;
  const m = new T.MeshStandardMaterial({
    map: wood,
    roughness: 0.56,
    bumpMap: wood,
    bumpScale: 0.51,
  });
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 worldDesk;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nworldDesk=(modelMatrix*vec4(position,1.)).xyz;',
      );
    s.fragmentShader =
      'varying vec3 worldDesk;\n' +
      windowLight +
      '\n' +
      s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
  roughnessFactor=clamp(.68-3.*diffuseColor.g,.42,.72);`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
  vec2 p=worldDesk.xz;
  float fall=1.-.46*smoothstep(360.,1580.,length(p));
  outgoingLight*=windowLight(worldDesk)*fall*(.76+.24*smoothstep(-480.,70.,p.x));

  float streak=exp(-abs(p.x+325.)*.006)*smoothstep(20.,300.,p.y);
  outgoingLight+=streak*diffuseColor.rgb*.75;
  #include <opaque_fragment>`,
        );
  };
  const surface = new T.Mesh(new T.PlaneGeometry(640000, 640000), m);
  surface.rotation.x = -Math.PI / 2;
  surface.receiveShadow = true;
  scene.add(surface);
  return {
    dispose() {
      surface.geometry.dispose();
      m.dispose();
    },
  };
}
