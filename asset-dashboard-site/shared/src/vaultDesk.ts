import * as T from 'three';
import { charcoal } from './vaultArt.ts';

// Project the same window onto every surface along the key light in world space.
export const windowLight = `
float windowLight(vec3 p){
 vec2 floorPoint=p.xz+vec2(1.12,.24)*p.y;
 float u=dot(floorPoint,vec2(.9,-.435));
 float v=dot(floorPoint,vec2(.435,.9));
 float beams=(1.-smoothstep(0.,114.,abs(floorPoint.x-590.)))+
 .8*(1.-smoothstep(0.,109.,abs(floorPoint.x-757.)))+
 .67*(1.-smoothstep(0.,112.,abs(floorPoint.x-924.)));
 return .66+.35*(1.-smoothstep(-150.,420.,u))+
 1.97*beams*(1.-smoothstep(-390.,-50.,v));
}`;
// Percentage-closer soft shadows. Search the light depth buffer for occluders,
// then integrate over a disc whose radius grows with the blocker-receiver gap.
export function windowShadows(material: T.MeshStandardMaterial) {
  const original = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-window';
  material.onBeforeCompile = (s, r) => {
    original.call(material, s, r);
    const source = T.ShaderChunk.shadowmap_pars_fragment;
    const begin = source.indexOf(
      '#if defined( SHADOWMAP_TYPE_PCF )',
      source.indexOf('float getShadow('),
    );
    const end = source.indexOf('#endif', begin);
    const filter = `
  float angle=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
  vec2 dir=vec2(cos(angle),sin(angle));
  mat2 spin=mat2(-.73737,.67549,-.67549,-.73737);
  float gap=0.,hits=0.;
  for(int i=0;i<10;i++){
    dir=spin*dir;
    vec2 off=dir*sqrt((float(i)+.25)/10.)*.029;
    float dz=shadowCoord.z-unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy+off));
    if(dz>length(off)*.56+.00045){gap+=dz;hits+=1.;}
  }
  float width=clamp(.31*gap/max(1.,hits),1.45/shadowMapSize.x,.055);
  float lit=0.;
  int count=shadowMapSize.x<900.?8:24;
  for(int i=0;i<24;i++){
    if(i>=count)break;
    dir=spin*dir;
    vec2 off=dir*width*sqrt((float(i)+.35)/float(count));
    float dz=shadowCoord.z-unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy+off));
    lit+=1.-smoothstep(.00005,.0008+length(off)*.58,dz);
  }
  shadow=lit/float(count);
  `;
    s.fragmentShader = s.fragmentShader.replace(
      '#include <shadowmap_pars_fragment>',
      source.slice(0, begin) + filter + source.slice(end + 6),
    );
  };
}
export function writingDesk(
  scene: T.Scene,
  tex: (c: HTMLCanvasElement) => T.Texture,
  portrait: { value: boolean },
) {
  const wood = tex(charcoal());
  wood.wrapS = wood.wrapT = T.MirroredRepeatWrapping;
  wood.repeat.set(695, 869);
  wood.center.set(0.5, 0.5);
  wood.rotation = -0.45;
  const m = new T.MeshStandardMaterial({
    map: wood,
    roughness: 0.56,
    bumpMap: wood,
    bumpScale: 1.35,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.portrait = portrait;
    s.vertexShader =
      'varying vec3 worldDesk;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nworldDesk=(modelMatrix*vec4(position,1.)).xyz;',
      );
    s.fragmentShader =
      'uniform bool portrait; varying vec3 worldDesk;\n' +
      windowLight +
      '\n' +
      s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
  roughnessFactor=clamp(.72-6.2*diffuseColor.g,.39,.78);`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
  vec2 p=worldDesk.xz;
  if(portrait){
    // The wood normal and roughness scatter reflected window light as the eye moves.
    vec3 eye=normalize(cameraPosition-worldDesk);
    vec3 nw=inverseTransformDirection(normal,viewMatrix);
    vec3 ray=reflect(-eye,normalize(mix(vec3(0.,1.,0.),nw,.84)));
    float grain=clamp(diffuseColor.g*32.,.2,1.4);
    float spread=mix(.85,1.28,roughnessFactor);
    vec2 gold=(ray.xy-vec2(-.253,.45))/vec2(.046,.115)/spread;
    vec2 blue=(ray.xy-vec2(-.53,.324))/vec2(.115,.08)/spread;
    float grazing=pow(1.-max(0.,eye.y),3.);
    float reflectance=(.52+grazing)*(.15+.95*grain*grain)*smoothstep(.18,.65,-ray.z);
    vec3 windows=vec3(.203,.102,.044)*exp(-dot(gold,gold))+
      vec3(.002,.085,.081)*exp(-dot(blue,blue));
    outgoingLight=outgoingLight*vec3(.17,.23,.25)+
      reflectance*windows+vec3(.010,.015,.018)*grain;
  }else{
  float fall=1.-.46*smoothstep(360.,1580.,length(p));
  outgoingLight*=windowLight(worldDesk)*fall*(.76+.24*smoothstep(-480.,70.,p.x));

  float streak=exp(-abs(p.x+325.)*.006)*smoothstep(20.,300.,p.y);
  outgoingLight+=streak*diffuseColor.rgb*.53;
  outgoingLight*=.73+clamp(diffuseColor.g*8.,.05,.48);
  }
  #include <opaque_fragment>`,
        );
  };
  windowShadows(m);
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
