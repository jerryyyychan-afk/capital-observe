// CSS pixels throughout. Panel geometry is independent of the viewport sampling transform.
// No DOM capture, readback or texture made from the user's data.
// Clamp by physical space only. The same user bevel is applied to every
// surface in the shader, without measuring it again on slider input.
const fallbackExtent = (1 - Math.SQRT1_2) / (1 - 2 ** -0.4);
export function lensGeometry(width: number, height: number, radius: number, nativeCurve = false) {
  const side = Math.min(width, height);
  // CSS superellipse(2) already supplies a scaled fourth-power corner.
  // For a circular CSS fallback, smooth the optical edge more gently (p=2.5).
  // Preserve its cut at 45 degrees, where the inset is r * (1 - 2^(-1/p)).
  const extent = nativeCurve ? radius : radius * fallbackExtent;
  return { radius: Math.min(extent, side / 2), depth: side * 0.47, nativeCurve };
}

// Inverse of the fixed layer's CSS transform, about its center. The canvas
// and the material may have different sizes, especially in portrait.
export function backdropUV(
  x: number,
  y: number,
  layer: { left: number; top: number; width: number; height: number },
  inverse: { a: number; b: number; c: number; d: number },
) {
  const dx = x - layer.left - layer.width / 2,
    dy = y - layer.top - layer.height / 2;
  return [
    (inverse.a * dx + inverse.c * dy) / layer.width + 0.5,
    (inverse.b * dx + inverse.d * dy) / layer.height + 0.5,
  ];
}

export const defaults = {
  blur: 6,
  refraction: 100,
  light: 100,
  dispersion: 100,
  thickness: 100,
  bevel: 48,
  sharpness: 100,
  seam: 0,
  reflection: 100,
  motion: 100,
  tint: 30,
};
export type Glass = typeof defaults;
// Start the new lighting model on its calibrated defaults once. Named
// presets keep their original key so they survive this change.
export const glassKey = 'capital.glass.v3';
export const savedKey = 'capital.glass.v2.presets';
export const tiltKey = glassKey + '.tilt';
export const presets = [
  { name: '晶透', value: defaults },
  {
    name: '清浅',
    value: {
      ...defaults,
      blur: 1,
      thickness: 38,
      refraction: 64,
      dispersion: 32,
      seam: 12,
      bevel: 11,
      tint: 6,
    },
  },
  {
    name: '柔雾',
    value: {
      ...defaults,
      blur: 16,
      sharpness: 52,
      dispersion: 24,
      reflection: 25,
      light: 48,
      bevel: 22,
      tint: 28,
    },
  },
  {
    name: '棱镜',
    value: {
      ...defaults,
      thickness: 88,
      bevel: 29,
      reflection: 82,
      light: 78,
      sharpness: 98,
      motion: 52,
    },
  },
];
export function glassMax(k: keyof Glass) {
  return k === 'blur' ? 24 : k === 'bevel' ? 48 : 100;
}
export function glassValues(input: Partial<Glass> | null): Glass {
  const result = { ...defaults };
  for (const k of Object.keys(defaults) as (keyof Glass)[]) {
    const value = input?.[k];
    if (typeof value === 'number' && Number.isFinite(value))
      result[k] = Math.max(k === 'bevel' ? 3 : 0, Math.min(glassMax(k), Math.round(value)));
  }
  return result;
}
export type Scheme = { name: string; value: Glass };
export function readSchemes(): Scheme[] {
  try {
    const list = JSON.parse(localStorage.getItem(savedKey) || '[]');
    if (!Array.isArray(list)) return [];
    return list
      .filter(
        (o) =>
          typeof o?.name === 'string' && o.name.trim() && o.value && typeof o.value === 'object',
      )
      .map((o) => ({ name: o.name.slice(0, 24), value: glassValues(o.value) }));
  } catch {
    return [];
  }
}
// The sharp reflection stays on the closest part of the perimeter, even
// when the pointer is too far from it for the softer pool of light to reach.
export function pointerBeam(x: number, y: number, width: number, height: number) {
  const d = Math.min(x, width - x, y, height - y);
  if (d < 0 || width <= 0 || height <= 0) return null;
  const span = Math.min(176, Math.max(width, height) * 0.38);
  return {
    x,
    y,
    core: Math.hypot(d, span * 0.12),
    reach: Math.hypot(d, span),
    power: 0.44 + 0.56 * Math.exp(-d / 125),
  };
}

export function lightAngle(input: number, amount: number) {
  return (Math.max(-1, Math.min(1, input)) * Math.sqrt(amount / 100) * Math.PI) / 12;
}

export function readGlass() {
  try {
    return glassValues(JSON.parse(localStorage.getItem(glassKey) || 'null'));
  } catch {
    return { ...defaults };
  }
}

// Keep the drawing surface in document coordinates, including fractional scrolling.
// Moving the window changes only the sampling point on the fixed light source.
export function glassWindow(scroll: number, height: number, previous: number) {
  const pad = Math.ceil(height * 0.14);
  const top = Math.abs(scroll - previous - pad) <= pad * 0.68 ? previous : Math.floor(scroll) - pad;
  return { top, height: height + pad * 2, offset: top - scroll };
}

const vertex = `#version 300 es
uniform vec2 viewport;
uniform vec4 rect;
uniform float offset;
out vec2 local;
out vec2 screen;
void main(){
  vec2 corner=vec2((gl_VertexID&1)==1?1.:-1.,gl_VertexID>=2?1.:-1.);
  local=corner*rect.zw*.5;
  vec2 point=rect.xy+rect.zw*.5+local;
  screen=point+vec2(0.,offset);
  gl_Position=vec4(point/viewport*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`;

const fragment = `#version 300 es
precision highp float;
uniform sampler2D light;
uniform mat3 uvMap;
uniform vec4 rect;
uniform vec4 lens;
uniform vec2 tone;
uniform vec3 coolLight, warmLight;
uniform vec4 optics;
uniform vec4 shape;
uniform vec2 direction;
uniform vec2 ambient;
uniform float density;
in vec2 local;
in vec2 screen;
out vec4 result;

// Sample the same transformed material as the CSS backdrop. Convert each
// wavelength to the theme before separating the channels, even in grayscale.
vec3 tint(vec3 tex, vec2 uv){
  if(tone.x>0.){
    float l=dot(tex,vec3(.3,.59,.11));
    if(tone.x==1. || tone.x==3.){
      vec3 dye=tone.x==1.? vec3(170.,132.,46.)/255.
        : mix(coolLight,warmLight,clamp((uv.x-.32)/.40,0.,1.));
      tex=dye+l-dot(dye,vec3(.3,.59,.11));
      float lo=min(tex.r,min(tex.g,tex.b)),hi=max(tex.r,max(tex.g,tex.b));
      if(lo<0.) tex=l+(tex-l)*l/max(.001,l-lo);
      if(hi>1.) tex=l+(tex-l)*(1.-l)/max(.001,hi-l);
    }else tex=mix(vec3(dot(tex,vec3(.213,.715,.072))),tex,.1);
  }
  float fade=smoothstep(0.,.30,uv.y)*(1.-smoothstep(.87,1.,uv.y));
  return mix(vec3(11.,13.,15.)/255.,tex,fade*tone.y);
}

vec3 sampleAt(vec2 p,float level){
  vec2 uv=(uvMap*vec3(p,1.)).xy;
  return tint(textureLod(light,uv,level).rgb,uv);
}

// Four bilinear taps from the existing mip pyramid. The blur diameter
// stays in CSS pixels when the render resolution or orientation changes.
vec3 frost(vec2 p,float blur){
  vec2 uv=(uvMap*vec3(p,1.)).xy;
  float level=log2(max(1.,blur*density*1.75));
  if(ambient.y>0.) return tint(textureLod(light,uv,level+.34).rgb,uv);
  vec2 v=mat2(uvMap)*vec2(.78,.32)*blur;
  vec2 w=mat2(uvMap)*vec2(-.32,.78)*blur;
  return tint(.25*(textureLod(light,uv+v,level).rgb+textureLod(light,uv-v,level).rgb
    +textureLod(light,uv+w,level).rgb+textureLod(light,uv-w,level).rgb),uv);
}

void main(){
  float radius=lens.x,depth=min(shape.y,lens.y);
  vec2 q=abs(local)-rect.zw*.5+radius;
  vec2 arc=max(q,0.);
  // Evaluate the Lp boundary only in the four corner patches. The gradient
  // corrects the distance along the diagonal so the specular line stays thin.
  float d=radius-max(q.x,q.y);
  if(min(q.x,q.y)>0.){
    vec2 power=lens.w>0. ? arc*arc*arc : arc*sqrt(arc);
    float sum=dot(arc,power);
    float extent=lens.w>0. ? sqrt(sqrt(sum)) : pow(sum,.4);
    float slope=length(power)*extent/max(sum,.000001);
    d=(radius-extent)/mix(1.,max(.8,slope),smoothstep(.45,1.,extent/radius));
  }
  // Convert one raster sample to CSS pixels before any divergent branches.
  float pixel=length(vec2(dFdx(d),dFdy(d)));
  if(d<0.) discard;
  float blur=optics.x*mix(1.,.55,lens.z);
  float body=smoothstep(0.,2.,blur);
  if(d>=depth){
    if(body==0.) discard;
    result=vec4(frost(screen,blur)*body,body);
    return;
  }
  vec2 field=max(q+max(d-radius+2.,d*.78),0.);
  if(min(field.x,field.y)>0.){
    vec2 gradient=lens.w>0. ? field*field*field : field*sqrt(field);
    // Blend back to the wider bevel field away from the specular lip.
    field=mix(normalize(gradient),normalize(field),smoothstep(0.,depth,d));
  }
  vec2 n=sign(local)*normalize(field+vec2(.00001));
  float rim=1.-d/depth;
  // Snell's law for a rounded edge with sin(incidence) = rim^2.
  // No inverse trig per pixel. Short wavelengths bend further.
  float sinI=rim*rim;
  float cosI=sqrt(max(0.,1.-sinI*sinI));
  float sinT=sinI/1.5;
  float bend=sinI*sqrt(1.-sinT*sinT)-cosI*sinT;
  vec2 shift=-n*depth*bend*optics.y*(.32+1.5*shape.x);
  vec2 p=screen+shift;
  float edge=smoothstep(.05,.78,rim);
  float spread=optics.w*min(9.,length(shift)*.22)*edge;
  float level=log2(max(1.,density*(1.+blur*.065)));
  vec3 rgb=sampleAt(p,level);
  if(spread>(ambient.y > 0. ? .45 : .025)) {
    rgb.r=sampleAt(p+n*spread,level).r;
    rgb.b=sampleAt(p-n*spread,level).b;
  }
  // Coverage is in CSS pixels. Separate the white specular lip from
  // the dispersed background and the inner surface of the glass.
  float halfPixel=max(.001,pixel*.5);
  float outer=smoothstep(-halfPixel,halfPixel,d);
  float softness=1.-shape.z;
  float width=1.13+softness*.8;
  float line=1.-smoothstep(width-halfPixel,width+halfPixel+softness*1.5,d);
  if(body>0. && edge<1.) rgb=mix(frost(screen,blur),rgb,edge);

  float inset=min(depth*.7,1.6+shape.x*2.15);
  float inner=1.-smoothstep(.16,.52+halfPixel,abs(d-inset));
  rgb*=1.-shape.w*inner*(.46+.48*shape.x);
  if(line>0. && optics.z>0.){
    // A single softbox above the upper-left corner. Evaluate incidence
    // against the bevel normal and distance along the reflecting edge.
    // At full reflection, even a bright backdrop cannot light the reverse.
    vec2 uv=local/rect.zw;
    vec2 source=direction*.68;
    vec2 delta=source-uv;
    vec2 tangent=vec2(-n.y,n.x);
    float along=dot(delta,tangent);
    float incidence=max(dot(n,direction),0.);
    float spot=exp2(-15.*along*along);
    float key=incidence*incidence*(.024+spot*2.1);
    float glint=key*(1.+1.3*incidence*incidence);
    // Sample the incident light outside the rim, using the very same
    // fixed page texture. No content pixels or frame readbacks.
    vec2 incident=screen+n*(4.+shape.x*14.);
    vec3 env=sampleAt(incident,level+1.);
    if(ambient.y==0. && ambient.x>0.){
      tangent*=2.5;
      env=.5*env+.25*(sampleAt(incident+tangent,level)+sampleAt(incident-tangent,level));
    }
    float energy=dot(env,vec3(.24,.65,.11));
    vec3 hue=env/max(.08,max(env.r,max(env.g,env.b)));
    vec3 reflection=mix(vec3(.96,.99,1.),hue,ambient.x*smoothstep(.05,.32,energy)*.76);
    float highlight=1.-exp2(-optics.z*glint*(1.35+ambient.x*energy*1.1));
    rgb=mix(rgb,reflection,line*highlight);
  }
  float alpha=mix(edge,1.,body)*outer;
  result=vec4(clamp(rgb,0.,1.)*alpha,alpha);
}`;

function renderer(gl: WebGL2RenderingContext) {
  const program = gl.createProgram(),
    texture = gl.createTexture();
  if (!program || !texture) {
    dispose();
    return;
  }
  function dispose() {
    gl.deleteTexture(texture);
    gl.useProgram(null);
    gl.deleteProgram(program);
  }
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      dispose();
      return;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    dispose();
    return;
  }
  gl.useProgram(program);
  // Premultiplied source-over keeps nested control rims from erasing the panel.
  gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const loc = (name: string) => gl.getUniformLocation(program, name);
  let texWidth = 1,
    texHeight = 1;
  const offset = loc('offset'),
    density = loc('density'),
    optics = loc('optics'),
    shape = loc('shape'),
    direction = loc('direction'),
    ambient = loc('ambient'),
    viewport = loc('viewport'),
    uv = loc('uvMap'),
    tone = loc('tone'),
    coolLight = loc('coolLight'),
    warmLight = loc('warmLight'),
    rect = loc('rect'),
    lens = loc('lens');
  return {
    dispose,
    upload(img: HTMLImageElement) {
      texWidth = img.naturalWidth;
      texHeight = img.naturalHeight;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      return gl.getError() === gl.NO_ERROR;
    },
    setup(style: CSSStyleDeclaration, theme: string) {
      const layer = {
        left: parseFloat(style.left),
        top: parseFloat(style.top),
        width: parseFloat(style.width),
        height: parseFloat(style.height),
      };
      const inverse = new DOMMatrix(style.transform).inverse();
      const [u, v] = backdropUV(0, 0, layer, inverse);
      if (!Number.isFinite(u + v)) return false;
      if (theme === 'battle') {
        const tint = (name: string) =>
          style
            .getPropertyValue(name)
            .trim()
            .split(/\s+/)
            .map((v) => Number(v) / 255);
        gl.uniform3fv(coolLight, tint('--cool-light'));
        gl.uniform3fv(warmLight, tint('--warm-light'));
      }
      gl.uniform2f(
        tone,
        theme === 'blueprint' ? 1 : theme === 'settings' ? 2 : theme === 'battle' ? 3 : 0,
        parseFloat(style.opacity),
      );
      gl.uniform1f(density, Math.max(texWidth / layer.width, texHeight / layer.height));
      gl.uniformMatrix3fv(uv, false, [
        inverse.a / layer.width,
        inverse.b / layer.height,
        0,
        inverse.c / layer.width,
        inverse.d / layer.height,
        0,
        u,
        v,
        1,
      ]);
      return true;
    },
    material(settings: Glass) {
      gl.uniform4f(
        optics,
        settings.blur,
        settings.refraction * 0.033,
        settings.light * 0.014,
        settings.dispersion * 0.01,
      );
      gl.uniform4f(
        shape,
        settings.thickness * 0.01,
        settings.bevel,
        settings.sharpness * 0.01,
        settings.seam * 0.01,
      );
    },
    lighting(settings: Glass, angle: number, fast: boolean) {
      gl.uniform2f(direction, -Math.sin(0.61 - angle), -Math.cos(0.61 - angle));
      gl.uniform2f(ambient, settings.reflection * 0.01, fast ? 1 : 0);
    },
    start(width: number, height: number, sampleOffset: number) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(viewport, width, height);
      gl.uniform1f(offset, sampleOffset);
    },
    draw(s: Surface, top: number) {
      gl.uniform4f(rect, s.x, s.y - top, s.width, s.height);
      gl.uniform4f(lens, s.radius, s.depth, s.control ? 1 : 0, s.nativeCurve ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}

type Surface = {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  nativeCurve: boolean;
  depth: number;
  control: boolean;
};

const panels =
  '.sidebar, .wealth, .gs-host.wv-cover, .panel, .chart-section, .allocation-instrument, .holdings-section, .records-table, .metric, .insight, .fire-metrics > div, .bp-card';
const controls =
  '.nav.active, button.primary, .wv-actions > button, .segmented, .wv-choices, .segmented button.selected, .wv-choices button[aria-pressed="true"], .toolbar button:not(.segmented *, .wv-choices *), .bp-actions button, .button, .search';
const selector = panels + ', ' + controls;

function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
  });
  return gl ? renderer(gl) : undefined;
}

export function mountOptics(canvas: HTMLCanvasElement, fixed: HTMLCanvasElement) {
  const root = fixed.parentElement!;
  const less = matchMedia('(prefers-reduced-transparency: reduce)');
  const compact = matchMedia('(max-width: 600px)');
  let stopped = false,
    frame = 0,
    dirty = true,
    texture = '',
    loading: HTMLImageElement | undefined;
  let gpu: ReturnType<typeof renderer>;
  let navGpu: ReturnType<typeof renderer>;
  let source: HTMLImageElement | undefined, navSource: HTMLImageElement | undefined;
  let settings = readGlass();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let w = 0,
    h = 0,
    tileTop = NaN,
    navKey = '',
    navWidthCSS = 0;
  let surfaces: Surface[] = [],
    navigation: Surface[] = [];
  let materialDirty = true,
    navDirty = true;
  let current = 0,
    target = 0,
    lastTime = 0;
  let fast = false,
    lastScroll = window.scrollY,
    settle = 0,
    resizeTimer = 0;
  let origin: number | undefined,
    tilt = false;

  function schedule() {
    if (gpu && !frame && !stopped && !document.hidden && !less.matches)
      frame = requestAnimationFrame(paint);
  }
  function invalidate() {
    dirty = true;
    schedule();
  }
  function applySettings() {
    root.style.setProperty('--glass-radius', settings.blur + 'px');
    root.style.setProperty('--glass-light', String(settings.light / 100));
    root.style.setProperty('--glass-tint', settings.tint + '%');
    root.style.setProperty('--glass-motion', String(settings.motion / 100));
    materialDirty = true;
    if (!settings.motion) neutral();
    schedule();
  }
  function change(e: Event) {
    const active = !!settings.motion;
    settings = glassValues((e as CustomEvent<Glass>).detail);
    if (active !== !!settings.motion) syncTilt();
    applySettings();
  }
  function aim(value: number) {
    if (!gpu || reduced.matches || !settings.motion || document.hidden) return;
    const next = Math.max(-1, Math.min(1, value));
    // Ignore stationary sensor noise; the last animation frame can sleep.
    if (Math.abs(next - target) < 0.012) return;
    target = next;
    schedule();
  }
  function neutral() {
    clearLight();
    origin = undefined;
    target = 0;
    if (reduced.matches || !settings.motion || document.hidden) current = 0;
    navDirty = true;
    schedule();
  }
  // Keep the overhead key light. The pointer is a second, local source
  // painted at display resolution without redrawing the WebGL backdrop.
  let lightFrame = 0;
  let lit: HTMLElement | null = null;
  let geometry = new WeakMap<HTMLElement, Surface>();
  function clearLight() {
    if (lightFrame) cancelAnimationFrame(lightFrame);
    lightFrame = 0;
    if (lit) lit.dataset.lightActive = 'false';
    lit = null;
  }
  function pointer(e: PointerEvent) {
    const target = e.target;
    if (
      (e.pointerType !== 'mouse' && e.pointerType !== 'pen') ||
      !settings.motion ||
      reduced.matches ||
      less.matches ||
      document.hidden ||
      !(target instanceof Element) ||
      !root.contains(target) ||
      target.closest('.glass-tuner, .modal, .journal-dialog, .wv-full, .wv-sheet')
    )
      return clearLight();
    const card = target.closest<HTMLElement>(panels + ', .wv-actions > button, .nav.active');
    if (lit !== card) clearLight();
    if (!card) return;
    lit = card;
    const { clientX, clientY } = e;
    if (lightFrame) cancelAnimationFrame(lightFrame);
    lightFrame = requestAnimationFrame(() => {
      lightFrame = 0;
      if (!card.isConnected) return clearLight();
      // Use the very same rectangles as the glass pass. CSS fallback
      // still works on browsers without WebGL.
      const cached = gpu && !dirty && geometry.get(card);
      const box = cached || card.getBoundingClientRect();
      const top = cached && !card.closest('.sidebar') ? cached.y - window.scrollY : box.y;
      const beam = pointerBeam(clientX - box.x, clientY - top, box.width, box.height);
      if (!beam) return clearLight();
      card.style.setProperty('--light-x', beam.x + 'px');
      card.style.setProperty('--light-y', beam.y + 'px');
      card.style.setProperty('--light-core', beam.core + 'px');
      card.style.setProperty('--light-reach', beam.reach + 'px');
      card.style.setProperty('--light-power', String(beam.power));
      if (card.dataset.lightActive !== 'true') card.dataset.lightActive = 'true';
    });
  }
  function orient(e: DeviceOrientationEvent) {
    if (e.gamma === null || e.beta === null || !Number.isFinite(e.gamma + e.beta)) return;
    const angle = ((screen.orientation?.angle ?? 0) * Math.PI) / 180;
    const reading = e.gamma * Math.cos(angle) + e.beta * Math.sin(angle);
    origin ??= reading;
    aim((reading - origin) / 24);
  }
  function syncTilt() {
    window.removeEventListener('deviceorientation', orient);
    if (tilt && !reduced.matches && !less.matches && !document.hidden && settings.motion && gpu)
      window.addEventListener('deviceorientation', orient);
    neutral();
  }
  function toggleTilt(e: Event) {
    tilt = Boolean((e as CustomEvent<boolean>).detail);
    root.dataset.tilt = tilt ? 'on' : 'off';
    syncTilt();
  }
  function scrollPage() {
    clearLight();
    if (!gpu || document.hidden) return;
    const y = window.scrollY;
    if (Math.abs(y - lastScroll) > 9 || fast) {
      fast = true;
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        fast = false;
        schedule();
      }, 115);
    }
    lastScroll = y;
    schedule();
  }
  function resize() {
    clearLight();
    window.clearTimeout(resizeTimer);
    // Let Safari finish animating its toolbar before reallocating the canvas.
    if (
      compact.matches &&
      w === document.documentElement.clientWidth &&
      Math.abs(window.innerHeight - h) < h * 0.24
    ) {
      resizeTimer = window.setTimeout(invalidate, 120);
    } else {
      origin = undefined;
      invalidate();
    }
  }

  const sizes = new ResizeObserver(invalidate);
  const observed = new Set<Element>();
  const mutations = new MutationObserver((records) => {
    if (!gpu) return;
    if (
      records.some(
        (m) =>
          !(m.target instanceof SVGElement) &&
          !(m.target instanceof Element && m.target.closest('.glass-settings')) &&
          (m.type === 'attributes' ||
            [...m.addedNodes, ...m.removedNodes].some((n) => n instanceof HTMLElement)),
      )
    )
      invalidate();
  });
  function fallback() {
    clearLight();
    window.removeEventListener('deviceorientation', orient);
    delete root.dataset.optics;
    loading = undefined;
    texture = navKey = '';
    materialDirty = navDirty = true;
    current = target = 0;
    fast = false;
    window.clearTimeout(settle);
    window.clearTimeout(resizeTimer);
    sizes.disconnect();
    observed.clear();
    surfaces = [];
    gpu?.dispose();
    gpu = undefined;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    clearNav();
    if (canvas.width) canvas.width = 0;
    source = undefined;
  }
  function clearNav() {
    navGpu?.dispose();
    navGpu = undefined;
    navSource = undefined;
    if (fixed.width) fixed.width = 0;
  }
  function reset() {
    fallback();
    if (less.matches || stopped) return;
    gpu = createRenderer(canvas);
    syncTilt();
    invalidate();
  }
  function load(url: string) {
    if (loading?.src === url) return;
    if (root.dataset.optics) root.dataset.optics = 'loading';
    const image = (loading = new Image());
    image.onload = () => {
      if (loading !== image || !gpu) return;
      if (new URL(image.currentSrc || image.src).origin !== location.origin || !gpu.upload(image)) {
        fallback();
        return;
      }
      texture = url;
      source = image;
      loading = undefined;
      invalidate();
    };
    image.onerror = () => {
      if (loading === image) fallback();
    };
    image.src = url;
  }

  // No DOM measurement on window scroll. Cache scrollable surfaces in page
  // space, and render the non-scrolling navigation just once per change.
  function measure(scroll: number) {
    if (!gpu) return false;
    const style = getComputedStyle(root, '::before');
    const src = style.backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
    if (!src) {
      fallback();
      return false;
    }
    const url = new URL(src, location.href);
    if (url.origin !== location.origin) {
      fallback();
      return false;
    }
    if (!source || texture !== url.href) {
      load(url.href);
      return false;
    }
    loading = undefined;
    w = root.clientWidth;
    h = window.innerHeight;
    if (!w || !h) return false;
    const theme = root.dataset.theme ?? '';
    if (!gpu.setup(style, theme)) {
      fallback();
      return false;
    }

    const targets = new Set<Element>([root]);
    geometry = new WeakMap();
    surfaces = [];
    navigation = [];
    for (const el of root.querySelectorAll<HTMLElement>(selector)) {
      if (el.closest('.modal,.wv-full,.wv-sheet')) continue;
      const pinned = !!el.closest('.sidebar');
      // Phone navigation and horizontally scrolling choices are native
      // backdrop surfaces. Never project document edges into a sticky bar.
      if (pinned && compact.matches) continue;
      targets.add(el);
      const box = el.getBoundingClientRect();
      if (box.width < 4 || box.height < 4) continue;
      const css = getComputedStyle(el);
      if (css.visibility === 'hidden') continue;
      if (
        el.matches('button') &&
        el.parentElement &&
        el.parentElement.scrollWidth > el.parentElement.clientWidth + 1 &&
        getComputedStyle(el.parentElement).overflowX === 'auto'
      )
        continue;
      const control = el.matches(controls);
      const corner = css.getPropertyValue('corner-top-left-shape');
      const geo = lensGeometry(
        box.width,
        box.height,
        parseFloat(css.borderTopLeftRadius) || 0,
        corner === 'squircle' || corner === 'superellipse(2)',
      );
      const surface = {
        x: box.left,
        y: box.top + (pinned ? 0 : scroll),
        width: box.width,
        height: box.height,
        control,
        ...geo,
      };
      geometry.set(el, surface);
      (pinned ? navigation : surfaces).push(surface);
    }
    for (const el of observed)
      if (!targets.has(el)) {
        sizes.unobserve(el);
        observed.delete(el);
      }
    for (const el of targets)
      if (!observed.has(el)) {
        sizes.observe(el);
        observed.add(el);
      }
    const height = glassWindow(scroll, h, NaN).height;
    const ratio = Math.min(
      devicePixelRatio,
      compact.matches ? 1.55 : 2,
      Math.sqrt(3000000 / (w * height)),
    );
    const widthPx = Math.round(w * ratio),
      heightPx = Math.round(height * ratio);
    if (canvas.width !== widthPx) canvas.width = widthPx;
    if (canvas.height !== heightPx) canvas.height = heightPx;
    canvas.style.height = height + 'px';
    tileTop = NaN;
    const key = JSON.stringify([w, h, ratio, texture, theme, navigation]);
    if (navKey !== key) {
      navKey = key;
      const width = Math.ceil(Math.max(0, ...navigation.map((s) => s.x + s.width)));
      const navWidth = Math.round(width * ratio),
        navHeight = Math.round(h * ratio);
      if (fixed.width !== navWidth) fixed.width = navWidth;
      if (fixed.height !== navHeight) fixed.height = navHeight;
      fixed.style.width = width + 'px';
      fixed.style.height = h + 'px';
      // Never copy a WebGL frame to 2D. WebKit can discard the first
      // draw before it is composited. The small fixed strip is desktop only.
      if (width) {
        navGpu ??= createRenderer(fixed);
        if (
          !navGpu ||
          (navSource !== source && !navGpu.upload(source)) ||
          !navGpu.setup(style, theme)
        ) {
          fallback();
          return false;
        }
        navSource = source;
        navWidthCSS = width;
        materialDirty = navDirty = true;
      } else clearNav();
    }
    dirty = false;
    return true;
  }
  function paint(time: number) {
    frame = 0;
    if (!gpu || document.hidden) return;
    const scroll = window.scrollY;
    if (dirty && !measure(scroll)) return;
    const delta = Math.min(40, time - lastTime);
    lastTime = time;
    if (current !== target) {
      current += (target - current) * (1 - Math.exp(-delta / 90));
      if (Math.abs(current - target) < 0.008) current = target;
      else schedule();
      navDirty = true;
    }
    const angle = lightAngle(current, settings.motion);
    if (materialDirty) {
      gpu.material(settings);
      navGpu?.material(settings);
      materialDirty = false;
      navDirty = true;
    }
    if (navDirty && navGpu) {
      navGpu.lighting(settings, angle, false);
      navGpu.start(navWidthCSS, h, 0);
      for (const s of navigation) navGpu.draw(s, 0);
      navDirty = false;
    }
    gpu.lighting(settings, angle, fast);

    const tile = glassWindow(scroll, h, tileTop);
    if (tile.top !== tileTop) {
      tileTop = tile.top;
      canvas.style.top = tileTop + 'px';
    }
    gpu.start(w, tile.height, tile.offset);
    for (const s of surfaces) {
      if (s.y + s.height <= tileTop || s.y >= tileTop + tile.height) continue;
      gpu.draw(s, tileTop);
    }
    if (root.dataset.optics !== 'on') root.dataset.optics = 'on';
  }
  function lost(e: Event) {
    e.preventDefault();
    fallback();
  }
  applySettings();
  canvas.addEventListener('webglcontextlost', lost);
  fixed.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', reset);
  fixed.addEventListener('webglcontextrestored', reset);
  less.addEventListener('change', reset);
  mutations.observe(root, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['class', 'data-theme', 'aria-pressed', 'open', 'hidden'],
  });
  window.addEventListener(glassKey, change);
  window.addEventListener('scroll', scrollPage, { passive: true });
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', pointer, { passive: true });
  window.addEventListener('pointercancel', clearLight);
  window.addEventListener('pointerdown', clearLight);
  document.addEventListener('pointerleave', neutral);
  window.addEventListener('blur', neutral);
  window.addEventListener(tiltKey, toggleTilt);
  reduced.addEventListener('change', syncTilt);
  document.addEventListener('visibilitychange', invalidate);
  document.addEventListener('visibilitychange', syncTilt);
  reset();
  return () => {
    stopped = true;
    fallback();
    mutations.disconnect();
    less.removeEventListener('change', reset);
    canvas.removeEventListener('webglcontextlost', lost);
    fixed.removeEventListener('webglcontextlost', lost);
    canvas.removeEventListener('webglcontextrestored', reset);
    fixed.removeEventListener('webglcontextrestored', reset);
    window.removeEventListener(glassKey, change);
    window.removeEventListener('scroll', scrollPage);
    window.removeEventListener('resize', resize);
    window.removeEventListener('pointermove', pointer);
    window.removeEventListener('pointercancel', clearLight);
    window.removeEventListener('pointerdown', clearLight);
    document.removeEventListener('pointerleave', neutral);
    window.removeEventListener('blur', neutral);
    window.removeEventListener(tiltKey, toggleTilt);
    reduced.removeEventListener('change', syncTilt);
    document.removeEventListener('visibilitychange', invalidate);
    document.removeEventListener('visibilitychange', syncTilt);
  };
}
