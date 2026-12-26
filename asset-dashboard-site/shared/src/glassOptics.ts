// CSS pixels throughout. Render only the perimeter of each rounded rectangle.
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

const vertex = `#version 300 es
uniform vec2 viewport;
uniform vec4 rect;
uniform vec3 lens;
out vec2 local;
out vec2 screen;
void main(){
  // Join the outside and inside corners in a closed triangle strip.
  int k=(gl_VertexID/2)%4;
  vec2 corner=vec2((k==1||k==2)?1.:-1., k>=2?1.:-1.);
  float insetPx=(gl_VertexID%2==0)?0.:max(lens.x,lens.y);
  local=corner*(rect.zw*.5-insetPx);
  screen=rect.xy+rect.zw*.5+local;
  gl_Position=vec4(screen/viewport*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`;

const fragment = `#version 300 es
precision highp float;
uniform sampler2D light;
uniform mat3 uvMap;
uniform vec4 rect;
uniform vec3 lens;
uniform vec2 tone;
in vec2 local;
in vec2 screen;
out vec4 result;

vec3 material(vec2 p, float rim) {
  vec2 uv=(uvMap*vec3(p,1.)).xy;
  // Filter fine grain at grazing angles so a highlight does not streak.
  vec3 tex=textureLod(light,clamp(uv,0.,1.),1.55*rim*rim).rgb;
  float luminance=dot(tex,vec3(.3,.59,.11));
  if(tone.x==1.){
    // Match the blueprint's gold luminosity blend, including darks.
    vec3 gold=vec3(170.,132.,46.)/255.;
    tex=gold+luminance-dot(gold,vec3(.3,.59,.11));
    float lo=min(tex.r,min(tex.g,tex.b)), hi=max(tex.r,max(tex.g,tex.b));
    if(lo<0.) tex=luminance+(tex-luminance)*luminance/max(.001,luminance-lo);
    if(hi>1.) tex=luminance+(tex-luminance)*(1.-luminance)/max(.001,hi-luminance);
  }
  if(tone.x==2.) tex=mix(vec3(dot(tex,vec3(.213,.715,.072))),tex,.1);
  float fade=smoothstep(0.,.30,uv.y)*(1.-smoothstep(.87,1.,uv.y));
  return mix(vec3(11.,13.,15.)/255.,tex,fade*tone.y);
}

void main(){
  float radius=lens.x, depth=lens.y;
  vec2 q=abs(local)-rect.zw*.5+radius;
  vec2 arc=max(q,0.);
  float d=radius-length(arc)-min(max(q.x,q.y),0.);
  if(d<0.||d>=depth) discard;
  // Smooth the medial seam where the two straight bevels meet.
  vec2 field=max(q+max(d-radius+2.,d*.78),0.);
  vec2 normal=sign(local)*normalize(field+vec2(.00001));

  // Analytic derivative of the rounded lens profile. Air to glass, n=1.5.
  float rim=1.-d/depth;
  float slope=rim*rim*rim/pow(max(.00001,1.-pow(rim,4.)),.75);
  float incidence=atan(slope);
  float bend=.62*sin(incidence-asin(sin(incidence)/1.5));
  vec2 shift=-normal*depth*lens.z*bend;
  vec3 rgb=material(screen+shift,rim);
  float facing=dot(normal,vec2(-.422618,-.906308));
  float key=pow(max(0.,facing),1.6);
  float fill=.55*pow(max(0.,-facing),1.6);
  float line=1.-smoothstep(.3,2.25,d);
  float energy=dot(rgb,vec3(.24,.64,.12));
  float spec=line*(.21+key+fill)*.9+(.13+.43*energy)*pow(rim,1.85)*key;
  // A second, narrower glint where light exits the far bevel.
  float glint=exp(-pow(abs(d-depth*.13)/max(1.,depth*.095),2.));
  spec+=glint*(.065+energy*.34)*(.14+fill+key);
  // Concentrate light at the rim without brightening the center.
  rgb+=.45*rgb*(1.-rgb)*rim;
  rgb+=spec*mix(vec3(.94,.98,1.),rgb,.25);
  float weight=smoothstep(0.,.58,rim)*smoothstep(0.,.85,d);
  // Match the transparent canvas at the strip's inner edge, even on WebKit
  // compositors that sample the drawing buffer before converting its alpha.
  result=vec4(clamp(rgb,0.,1.)*weight,weight);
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
  const viewport = loc('viewport'),
    uv = loc('uvMap'),
    tone = loc('tone'),
    rect = loc('rect'),
    lens = loc('lens');
  return {
    dispose,
    upload(img: HTMLImageElement) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      return gl.getError() === gl.NO_ERROR;
    },
    start(width: number, height: number, style: CSSStyleDeclaration, theme: string) {
      const layer = {
        left: parseFloat(style.left),
        top: parseFloat(style.top),
        width: parseFloat(style.width),
        height: parseFloat(style.height),
      };
      const inverse = new DOMMatrix(style.transform).inverse();
      const [u, v] = backdropUV(0, 0, layer, inverse);
      if (!Number.isFinite(u + v)) return false;
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(viewport, width, height);
      gl.uniform2f(
        tone,
        theme === 'blueprint' ? 1 : theme === 'settings' ? 2 : 0,
        parseFloat(style.opacity),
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
    draw(box: DOMRect, radius: number, control: boolean) {
      const geo = lensGeometry(box.width, box.height, radius, control);
      gl.uniform4f(rect, box.left, box.top, box.width, box.height);
      gl.uniform3f(lens, geo.radius, geo.depth, control ? 1.92 : 1.76);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 10);
    },
  };
}

const panels =
  '.sidebar, .wealth, .gs-host.wv-cover, .panel, .chart-section, .allocation-instrument, .holdings-section, .records-table, .metric, .insight, .fire-metrics > div, .bp-card';
const controls =
  '.nav.active, button.primary, .wv-actions > button, .segmented, .wv-choices, .segmented button.selected, .wv-choices button[aria-pressed="true"], .toolbar button, .bp-actions button, .button, .search';
const selector = panels + ', ' + controls;

export function mountOptics(canvas: HTMLCanvasElement) {
  const root = canvas.parentElement!;
  const less = matchMedia('(prefers-reduced-transparency: reduce)');
  let stopped = false,
    frame = 0,
    dirty = true,
    texture = '',
    loading: HTMLImageElement | undefined;
  let gpu: ReturnType<typeof renderer>;
  let surfaces: HTMLElement[] = [];
  const invalidate = () => {
    dirty = true;
    schedule();
  };
  const sizes = new ResizeObserver(schedule);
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
  function schedule() {
    if (gpu && !frame && !stopped && !document.hidden && !less.matches)
      frame = requestAnimationFrame(paint);
  }
  function fallback() {
    delete root.dataset.optics;
    loading = undefined;
    texture = '';
    sizes.disconnect();
    surfaces = [];
    gpu?.dispose();
    gpu = undefined;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }
  function reset() {
    fallback();
    if (less.matches || stopped) return;
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
    });
    if (!gl) return;
    gpu = renderer(gl);
    invalidate();
  }
  function load(url: string) {
    if (loading?.src === url) return;
    // Keep the fallback lenses asleep between theme changes.
    if (root.dataset.optics) root.dataset.optics = 'loading';
    const image = (loading = new Image());
    image.onload = () => {
      if (loading !== image || !gpu) return;
      if (new URL(image.currentSrc || image.src).origin !== location.origin || !gpu.upload(image)) {
        fallback();
        return;
      }
      texture = url;
      loading = undefined;
      invalidate();
    };
    image.onerror = () => {
      if (loading === image) fallback();
    };
    image.src = url;
  }
  function paint() {
    frame = 0;
    if (!gpu || document.hidden) return;
    const style = getComputedStyle(root, '::before');
    const src = style.backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
    if (!src) {
      fallback();
      return;
    }
    const url = new URL(src, location.href);
    if (url.origin !== location.origin) {
      fallback();
      return;
    }
    if (texture !== url.href) {
      load(url.href);
      return;
    }
    loading = undefined;
    if (dirty) {
      surfaces = Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
        (e) => !e.closest('.modal, .wv-full, .wv-sheet'),
      );
      sizes.disconnect();
      sizes.observe(root);
      for (const surface of surfaces) sizes.observe(surface);
      dirty = false;
    }
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(4000000 / (w * h)));
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    if (!gpu.start(w, h, style, root.dataset.theme ?? '')) {
      fallback();
      return;
    }
    for (const el of surfaces) {
      const box = el.getBoundingClientRect();
      if (
        box.width < 4 ||
        box.height < 4 ||
        box.bottom <= 0 ||
        box.right <= 0 ||
        box.top >= h ||
        box.left >= w
      )
        continue;
      const css = getComputedStyle(el);
      if (css.visibility === 'hidden') continue;
      const radius = parseFloat(css.borderTopLeftRadius) || 0;
      gpu.draw(box, radius, el.matches(controls));
    }
    if (root.dataset.optics !== 'on') root.dataset.optics = 'on';
  }
  function lost(e: Event) {
    e.preventDefault();
    fallback();
  }
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', reset);
  less.addEventListener('change', reset);
  mutations.observe(root, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['class', 'data-theme', 'aria-pressed', 'open', 'hidden'],
  });
  window.addEventListener('scroll', schedule, { capture: true, passive: true });
  window.addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', schedule);
  reset();
  return () => {
    stopped = true;
    fallback();
    sizes.disconnect();
    mutations.disconnect();
    less.removeEventListener('change', reset);
    canvas.removeEventListener('webglcontextlost', lost);
    canvas.removeEventListener('webglcontextrestored', reset);
    window.removeEventListener('scroll', schedule, true);
    window.removeEventListener('resize', schedule);
    document.removeEventListener('visibilitychange', schedule);
  };
}
