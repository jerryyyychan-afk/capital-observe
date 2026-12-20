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
    eyeToWorld: { value: new T.Matrix4() },
    range: { value: new T.Vector2(camera.near, camera.far) },
    pixel: { value: new T.Vector2() },
    focus: { value: 0 },
    aperture: { value: 1 },
    portrait: { value: false },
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
    uniform mat4 eyeToWorld;
    uniform float focus,aperture;
    uniform bool portrait;
    void main(){
      float z=texture2D(zMap,vUv).r;
      float distanceToEye=range.x*range.y/(range.y-z*(range.y-range.x));
      float blur=smoothstep(.13,.61,abs(1.-focus/distanceToEye))*aperture;
      if(portrait) blur=smoothstep(.24,.525,1.-focus/distanceToEye)*aperture;
      vec3 color=texture2D(colorMap,vUv).rgb;
      if(blur>.12){
        vec2 axis=vec2(1.,0.);
        for(int i=0;i<12;i++){
          axis=mat2(-.7374,.6755,-.6755,-.7374)*axis;
          color+=texture2D(colorMap,vUv+axis*pixel*blur*sqrt(float(i+1)/12.)).rgb;
        }
        color/=13.;
      }
      if(portrait){
        float air=smoothstep(.25,.72,1.-focus/distanceToEye);
        // Project the same distant window into the camera frustum in either frame.
        vec3 d=normalize((eyeToWorld*vec4(vUv*2.-1.,0.,1.)).xyz);
        vec3 r=vec3(d.x,.9703*d.y-.2419*d.z,.2419*d.y+.9703*d.z);
        vec2 sky=vec2(.673,.5)+r.xy/vec2(1.40,.443)/max(.1,-r.z);
        float q=sky.x+.35*(1.-sky.y);
        float beam=exp(-72.*abs(q-.955))+.42*exp(-38.*abs(q-.89));
        vec2 dust=sky*vec2(254.,84.);
        vec2 cell=floor(dust);
        float noise=fract(sin(dot(cell,vec2(11.438,70.327)))*21373.5);
        beam*=1.+smoothstep(.46,1.,noise)*exp(-9.*length(fract(dust)-vec2(noise,fract(noise*4.3))))*1.2;
        color+=vec3(1.,.44,.13)*smoothstep(.48,1.24,sky.y)*(.012+.88*beam)*(.03+.97*air)*smoothstep(.64,.9,sky.x)*smoothstep(.45,.75,-r.z);
        color+=vec3(0.,.012,.011)*air;
        vec2 bokeh=sky*vec2(3.,1.);
        color+=air*(vec3(.21,.16,.053)*exp(-1300.*dot(bokeh-vec2(1.31,.87),bokeh-vec2(1.31,.87)))+
                    vec3(.001,.055,.04)*exp(-490.*dot(bokeh-vec2(1.05,.975),bokeh-vec2(1.05,.975))));
        color*=.46+.54*smoothstep(.2,.64,vUv.x);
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
    draw(scene: T.Scene, dist: number, zoom: number, portrait = false) {
      const { width: w, height: h } = renderer.domElement;
      camera.updateMatrixWorld();
      uniforms.eyeToWorld.value
        .extractRotation(camera.matrixWorld)
        .multiply(camera.projectionMatrixInverse);
      uniforms.range.value.set(camera.near, camera.far);
      target.setSize(w, h);
      uniforms.pixel.value.set(1 / w, 1 / h);
      uniforms.focus.value = dist - Math.min(80, dist * 0.13);
      uniforms.aperture.value = Math.min(2.8, 1.5 * zoom ** 0.7) * renderer.getPixelRatio();
      uniforms.portrait.value = portrait;
      if (portrait) {
        uniforms.focus.value = dist - 27;
        uniforms.aperture.value = 5.2 * renderer.getPixelRatio();
      }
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
