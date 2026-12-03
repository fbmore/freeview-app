// <fv-mark>: the FreeView mark in chromatic metal, the app's splash-screen shader
// (FreeView/Support/ChromaticLogo.metal) ported to WebGL. Same signed distance, bevel,
// gradient, angle and RGB split, so it matches the app frame for frame.
//
//   <script src="/fvmark.js" defer></script>
//   <fv-mark size="168" motion="sweep"></fv-mark>
//
// motion: "sweep" (the splash: fades in while the metal sweeps once, then rests),
//         "loop" (the app's loading mark: sweeps there and back every 2.4 s), "still".
// invert: "1" for dark chrome on light backgrounds.
// Reduced motion shows it still. Without WebGL it falls back to /logo.png.
// Events: "fvmark:rest" when a sweep has settled.
(() => {
  if (customElements.get('fv-mark')) return;

  const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FRAG = `
precision highp float;
uniform vec2 size; uniform float phase, reveal, invert, dpr;
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h); }
float markDistance(vec2 p){
  float d=1e5;
  d=min(d,seg(p,vec2(192.363,124.247),vec2(122.044,124.247)));
  d=min(d,seg(p,vec2(122.044,124.247),vec2(122.044,194.566)));
  d=min(d,seg(p,vec2(319.646,124.247),vec2(389.966,124.247)));
  d=min(d,seg(p,vec2(389.966,124.247),vec2(389.966,194.566)));
  d=min(d,seg(p,vec2(122.044,329.434),vec2(122.044,399.753)));
  d=min(d,seg(p,vec2(122.044,399.753),vec2(192.363,399.753)));
  d=min(d,seg(p,vec2(389.966,329.434),vec2(389.966,399.753)));
  d=min(d,seg(p,vec2(389.966,399.753),vec2(319.646,399.753)));
  return d-18.247;
}
float gradientValue(float t, float w){
  t=fract(t); w=clamp(w,1e-4,0.04);
  float v=mix(1.,0.30,smoothstep(0.12,0.39,t));
  v=mix(v,1.,smoothstep(0.39-w,0.39+w,t));
  v=mix(v,0.22,smoothstep(0.48-w,0.48+w,t));
  return mix(v,1.,smoothstep(0.62-w,0.62+w,t));
}
float reflection(vec2 p, float bend, out float tilt){
  float d=markDistance(p);
  const float rounding=7.5*2.4; float e=0.75;
  vec2 g=vec2(markDistance(p+vec2(e,0.))-markDistance(p-vec2(e,0.)), markDistance(p+vec2(0.,e))-markDistance(p-vec2(0.,e)));
  g=length(g)>0.?normalize(g):vec2(0.);
  float inner=clamp(-d/rounding,0.,1.);
  tilt=sqrt(max(0.,1.-inner*inner));
  vec3 n=normalize(vec3(g*tilt,1.-tilt*0.6));
  float ang=-37.11*3.14159265/180.;
  vec2 uv=p/512.-0.5;
  vec2 r=vec2(cos(ang)*uv.x-sin(ang)*uv.y, sin(ang)*uv.x+cos(ang)*uv.y);
  return (r.x/2.+r.y)*2./0.5+(n.x*0.55+n.y*0.35)*bend+phase;
}
void main(){
  vec2 pos=vec2(gl_FragCoord.x, size.y-gl_FragCoord.y);   // top-left origin, as in SwiftUI
  float side=min(size.x,size.y);
  vec2 p=(pos-(size-side)*0.5)/side*512.;
  float pixel=512./side;
  float d=markDistance(p);
  float alpha=1.-smoothstep(-pixel,pixel,d);
  if(alpha<=0.){ gl_FragColor=vec4(0.); return; }
  float bend=clamp(side/dpr/200.,0.35,1.);
  float tilt,tx,ty;
  float t=reflection(p,bend,tilt);
  float w=0.5*max(abs(reflection(p+vec2(pixel,0.),bend,tx)-t), abs(reflection(p+vec2(0.,pixel),bend,ty)-t));
  float spread=0.10*(0.35+tilt);
  vec3 rgb=vec3(gradientValue(t+spread*0.12,w), gradientValue(t,w), gradientValue(t-spread*0.12,w));
  rgb=mix(rgb, rgb*vec3(1.,0.98,1.04), tilt*0.5);
  rgb=mix(rgb, 0.92-rgb*0.85, invert);
  float a=alpha*reveal;
  gl_FragColor=vec4(rgb*a,a);
}`;

  const REST = 0.55, SWEEP = 1.3, LOOP = 2.4;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  class FVMark extends HTMLElement {
    static observedAttributes = ['size', 'motion', 'invert'];
    connectedCallback() {
      if (!this.shadowRoot) {
        const root = this.attachShadow({ mode: 'open' });
        root.innerHTML = '<style>:host{display:inline-block;line-height:0}canvas,img{width:100%;height:100%;display:block}</style><canvas></canvas>';
        this.canvas = root.querySelector('canvas');
        if (!this.hasAttribute('role')) { this.setAttribute('role', 'img'); this.setAttribute('aria-label', 'FreeView'); }
        this.setupGL();
      }
      this.applySize();
      this.start = performance.now();
      this.visible = true;
      this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.kick(); });
      this.io.observe(this);
      this.kick();
    }
    disconnectedCallback() { this.io?.disconnect(); cancelAnimationFrame(this.raf); this.raf = 0; }
    attributeChangedCallback(name) {
      if (!this.canvas) return;
      if (name === 'size') this.applySize();
      if (name === 'motion') this.start = performance.now();
      this.kick();
    }
    /** Plays the splash sweep again (motion="sweep"). */
    replay() { this.start = performance.now(); this.rested = false; this.kick(); }

    applySize() {
      const s = parseFloat(this.getAttribute('size')) || 96;
      this.style.width = this.style.height = s + 'px';
      const px = Math.round(s * Math.min(devicePixelRatio || 1, 3));
      this.canvas.width = this.canvas.height = px;
    }
    setupGL() {
      const gl = this.canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
      if (!gl) { this.fallback(); return; }
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
      const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
      if (!vs || !fs) { this.fallback(); return; }
      const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { this.fallback(); return; }
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      this.gl = gl;
      this.u = Object.fromEntries(['size', 'phase', 'reveal', 'invert', 'dpr'].map((n) => [n, gl.getUniformLocation(prog, n)]));
      this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.fallback(); });
    }
    fallback() {
      this.gl = null;
      const img = document.createElement('img'); img.src = '/logo.png'; img.alt = '';
      this.canvas.replaceWith(img);
    }
    kick() { if (this.gl && !this.raf) this.raf = requestAnimationFrame((t) => this.frame(t)); }
    frame(now) {
      this.raf = 0;
      if (!this.gl || !this.isConnected) return;
      const motion = reduce.matches ? 'still' : (this.getAttribute('motion') || 'still');
      const elapsed = (now - this.start) / 1000;
      let phase = REST, reveal = 1, more = false;
      if (motion === 'sweep') {
        const s = Math.min(elapsed / SWEEP, 1), eased = 1 - Math.pow(1 - s, 3);
        phase = -0.35 + eased * (REST + 0.35); reveal = Math.min(1, s * 3); more = s < 1;
        if (!more && !this.rested) { this.rested = true; this.dispatchEvent(new Event('fvmark:rest')); }
      } else if (motion === 'loop') {
        const t = (elapsed % LOOP) / LOOP, tri = t < 0.5 ? t * 2 : 2 - t * 2, e = tri * tri * (3 - 2 * tri);
        phase = -0.35 + e * (REST + 0.35); more = true;
      }
      const gl = this.gl, c = this.canvas;
      gl.viewport(0, 0, c.width, c.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(this.u.size, c.width, c.height);
      gl.uniform1f(this.u.phase, phase); gl.uniform1f(this.u.reveal, reveal);
      gl.uniform1f(this.u.invert, parseFloat(this.getAttribute('invert')) || 0);
      gl.uniform1f(this.u.dpr, c.width / (parseFloat(this.getAttribute('size')) || 96));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (more && this.visible) this.kick();
    }
  }
  customElements.define('fv-mark', FVMark);
})();
