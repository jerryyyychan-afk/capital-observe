import * as T from 'three';

// Use the actual perspective depth, so rotation also changes what lies in the focus plane.
export function lens(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  if (
    !renderer.extensions.has('EXT_color_buffer_float') ||
    !gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)?.length
  )
    return;
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: 2,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const quad = new T.PlaneGeometry(2, 2);
  const uniforms = {
    colorMap: { value: target.texture },
    zMap: { value: target.depthTexture },
    range: { value: new T.Vector2(camera.near, camera.far) },
    pixel: { value: new T.Vector2() },
    focus: { value: 0 },
    aperture: { value: 1 },
  };
  const film = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: `varying vec2 vUv;
    void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 vUv;
    uniform sampler2D colorMap,zMap;
    uniform vec2 range,pixel;
    uniform float focus,aperture;
    void main(){
      float z=texture2D(zMap,vUv).r;
      float distanceToEye=range.x*range.y/(range.y-z*(range.y-range.x));
      float blur=smoothstep(.13,.61,abs(1.-focus/distanceToEye))*aperture;
      vec3 color=texture2D(colorMap,vUv).rgb;
      if(blur>.12){
        vec2 axis=vec2(1.,0.);
        for(int i=0;i<12;i++){
          axis=mat2(-.7374,.6755,-.6755,-.7374)*axis;
          color+=texture2D(colorMap,vUv+axis*pixel*blur*sqrt(float(i+1)/12.)).rgb;
        }
        color/=13.;
      }
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const screen = new T.Mesh(quad, film);
  screen.frustumCulled = false;
  const flat = new T.Camera();
  return {
    draw(scene: T.Scene, dist: number, zoom: number) {
      const { width: w, height: h } = renderer.domElement;
      uniforms.range.value.set(camera.near, camera.far);
      target.setSize(w, h);
      uniforms.pixel.value.set(1 / w, 1 / h);
      uniforms.focus.value = dist - Math.min(80, dist * 0.13);
      uniforms.aperture.value = Math.min(2.8, 1.5 * zoom ** 0.7) * renderer.getPixelRatio();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(screen, flat);
    },
    dispose() {
      target.dispose();
      film.dispose();
      quad.dispose();
    },
  };
}
