// CSS pixels throughout. Panel geometry is independent of the viewport sampling transform.
// No DOM capture, readback or texture made from the user's data.
export function lensGeometry(width: number, height: number, radius: number, control: boolean) {
  const side = Math.min(width, height);
  const depth = Math.min(
    side * 0.47,
    control ? Math.max(7, Math.min(22, side * 0.42)) : Math.max(18, Math.min(54, side * 0.14)),
  );
  return { radius: Math.min(radius, side / 2), depth };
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

export const defaults = { blur: 7, refraction: 72, light: 68, dispersion: 42 };
export type Glass = typeof defaults;
export const glassKey = 'capital.glass.v2';

export function glassValues(input: Partial<Glass> | null): Glass {
  const result = { ...defaults };
  for (const k of Object.keys(defaults) as (keyof Glass)[]) {
    const value = input?.[k];
    if (typeof value === 'number' && Number.isFinite(value))
      result[k] = Math.max(0, Math.min(k === 'blur' ? 24 : 100, Math.round(value)));
  }
  return result;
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
uniform vec3 lens;
uniform vec2 tone;
uniform vec4 optics;
uniform float density;
in vec2 local;
in vec2 screen;
out vec4 result;

// Sample the same transformed material as the CSS backdrop. Convert each
// wavelength to the theme before separating the channels, even in grayscale.
vec3 tint(vec3 tex, vec2 uv){
  if(tone.x>0.){
    float l=dot(tex,vec3(.3,.59,.11));
    if(tone.x==1.){
      vec3 gold=vec3(170.,132.,46.)/255.;
      tex=gold+l-dot(gold,vec3(.3,.59,.11));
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
  vec2 v=mat2(uvMap)*vec2(.78,.32)*blur;
  vec2 w=mat2(uvMap)*vec2(-.32,.78)*blur;
  return tint(.25*(textureLod(light,uv+v,level).rgb+textureLod(light,uv-v,level).rgb
    +textureLod(light,uv+w,level).rgb+textureLod(light,uv-w,level).rgb),uv);
}

void main(){
  float radius=lens.x,depth=lens.y;
  vec2 q=abs(local)-rect.zw*.5+radius;
  vec2 arc=max(q,0.);
  float d=radius-length(arc)-min(max(q.x,q.y),0.);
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
  vec2 n=sign(local)*normalize(field+vec2(.00001));
  float rim=1.-d/depth;
  // Snell's law for a rounded edge with sin(incidence) = rim^2.
  // No inverse trig per pixel. Short wavelengths bend further.
  float sinI=rim*rim;
  float cosI=sqrt(max(0.,1.-sinI*sinI));
  float sinT=sinI/1.5;
  float bend=sinI*sqrt(1.-sinT*sinT)-cosI*sinT;
  vec2 shift=-n*depth*bend*optics.y*mix(1.,1.2,lens.z);
  vec2 p=screen+shift;
  float edge=smoothstep(.05,.78,rim);
  float spread=optics.w*min(9.,length(shift)*.22)*edge;
  float level=log2(max(1.,density*(1.+blur*.065)));
  vec3 rgb=sampleAt(p,level);
  if(spread>.025) {
    rgb.r=sampleAt(p+n*spread,level).r;
    rgb.b=sampleAt(p-n*spread,level).b;
  }
  // A single achromatic reflection on the outer lip. Keep its coverage
  // independent of bevel depth, blur and dispersion. Filter the strip
  // analytically so a fractional DPR does not break the line at corners.
  float halfPixel=max(.001,pixel*.5);
  float width=mix(1.05,.9,lens.z);
  float outer=smoothstep(-halfPixel,halfPixel,d);
  float line=1.-smoothstep(width-halfPixel,width+halfPixel,d);
  float facing=dot(n,vec2(-.44,-.898));
  float key=max(facing,0.);
  float fill=max(-facing,0.);
  float corner=abs(n.x*n.y)*2.;
  // Vary reflection along the rim, never across the face. Broad panels
  // catch the key on the left and a weaker reflection on the lower right.
  vec2 uv=local/rect.zw;
  float along=dot(uv,vec2(abs(n.y),abs(n.x)));
  float falloff=smoothstep(-.42,.42,along);
  float glint=.12+key*key*mix(1.32,.36,falloff)
                  +fill*fill*mix(.19,.75,falloff)+.55*corner;
  float intensity=clamp(optics.z*glint,0.,1.);
  rgb=mix(rgb,vec3(.96,.99,1.),line*intensity);
  // Blend the clear shoulder into the frosted center without a rectangular seam.
  if(body>0. && edge<1.) rgb=mix(frost(screen,blur),rgb,edge);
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
    viewport = loc('viewport'),
    uv = loc('uvMap'),
    tone = loc('tone'),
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
    setup(style: CSSStyleDeclaration, theme: string, settings: Glass) {
      const layer = {
        left: parseFloat(style.left),
        top: parseFloat(style.top),
        width: parseFloat(style.width),
        height: parseFloat(style.height),
      };
      const inverse = new DOMMatrix(style.transform).inverse();
      const [u, v] = backdropUV(0, 0, layer, inverse);
      if (!Number.isFinite(u + v)) return false;
      gl.uniform2f(
        tone,
        theme === 'blueprint' ? 1 : theme === 'settings' ? 2 : 0,
        parseFloat(style.opacity),
      );
      gl.uniform1f(density, Math.max(texWidth / layer.width, texHeight / layer.height));
      gl.uniform4f(
        optics,
        settings.blur,
        settings.refraction * 0.033,
        settings.light * 0.014,
        settings.dispersion * 0.01,
      );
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
    start(width: number, height: number, sampleOffset: number) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(viewport, width, height);
      gl.uniform1f(offset, sampleOffset);
    },
    draw(s: Surface, top: number) {
      gl.uniform4f(rect, s.x, s.y - top, s.width, s.height);
      gl.uniform3f(lens, s.radius, s.depth, s.control ? 1 : 0);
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
  depth: number;
  control: boolean;
};

const panels =
  '.sidebar, .wealth, .gs-host.wv-cover, .panel, .chart-section, .allocation-instrument, .holdings-section, .records-table, .metric, .insight, .fire-metrics > div, .bp-card';
const controls =
  '.nav.active, button.primary, .wv-actions > button, .segmented, .wv-choices, .segmented button.selected, .wv-choices button[aria-pressed="true"], .toolbar button, .bp-actions button, .button, .search';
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
  let w = 0,
    h = 0,
    tileTop = NaN,
    navKey = '';
  let surfaces: Surface[] = [];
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
    invalidate();
  }
  function change(e: Event) {
    settings = glassValues((e as CustomEvent<Glass>).detail);
    applySettings();
  }
  const sizes = new ResizeObserver(invalidate);
  const observed = new Set<Element>();
  const mutations = new MutationObserver((records) => {
    if (!gpu) return;
    if (
      records.some(
        (m) =>
          !(m.target instanceof SVGElement) &&
          (m.type === 'attributes' ||
            [...m.addedNodes, ...m.removedNodes].some((n) => n instanceof HTMLElement)),
      )
    )
      invalidate();
  });
  function fallback() {
    delete root.dataset.optics;
    loading = undefined;
    texture = navKey = '';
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
    if (!gpu.setup(style, theme, settings)) {
      fallback();
      return false;
    }

    const targets = new Set<Element>([root]);
    surfaces = [];
    const navigation: Surface[] = [];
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
      const geo = lensGeometry(
        box.width,
        box.height,
        parseFloat(css.borderTopLeftRadius) || 0,
        control,
      );
      (pinned ? navigation : surfaces).push({
        x: box.left,
        y: box.top + (pinned ? 0 : scroll),
        width: box.width,
        height: box.height,
        control,
        ...geo,
      });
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
    const key = JSON.stringify([w, h, ratio, texture, theme, settings, navigation]);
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
          !navGpu.setup(style, theme, settings)
        ) {
          fallback();
          return false;
        }
        navSource = source;
        navGpu.start(width, h, 0);
        for (const s of navigation) navGpu.draw(s, 0);
      } else clearNav();
    }
    dirty = false;
    return true;
  }
  function paint() {
    frame = 0;
    if (!gpu || document.hidden) return;
    const scroll = window.scrollY;
    if (dirty && !measure(scroll)) return;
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
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', invalidate);
  document.addEventListener('visibilitychange', invalidate);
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
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', invalidate);
    document.removeEventListener('visibilitychange', invalidate);
  };
}
