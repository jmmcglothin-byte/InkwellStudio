/* Inkwell video engine. Draws a panel on the graphics card: layers at different depths, one camera, and a stack of effects.
   An effect is a small piece of GLSL with named settings. The built-in ones are in effects.js, and a project can add its own. */
(() => {
  const VERT = `#version 300 es
in vec2 a; out vec2 uv; uniform bool screen; void main(){ uv = a*.5+.5; if(screen) uv.y = 1.-uv.y; gl_Position = vec4(a,0,1); }`;
  // Each layer finds which point of the art lands on this pixel. Near things move further, so the answer is worked out step by step.
  const LAYER = `#version 300 es
precision highp float; in vec2 uv; layout(location=0) out vec4 color; layout(location=1) out vec4 place;
uniform sampler2D art, depth, mask; uniform vec2 size, center; uniform vec3 cam; uniform bool cut; uniform float cutSoft;
float d(vec2 p){ return texture(depth, p/size).r; }
vec4 w(float x){ float x2=x*x,x3=x2*x; return vec4(-.5*x+x2-.5*x3, 1.-2.5*x2+1.5*x3, .5*x+2.*x2-1.5*x3, -.5*x2+.5*x3); }
vec3 sharp(vec2 p){ vec2 q=p-.5, f=fract(q), b=floor(q); vec4 x=w(f.x), y=w(f.y); vec3 c=vec3(0);
  for(int j=0;j<4;j++) for(int i=0;i<4;i++) c += texelFetch(art, ivec2(clamp(b+vec2(i-1,j-1), vec2(0), size-1.)),0).rgb*x[i]*y[j]; return clamp(c,0.,1.); }
void main(){
  vec2 q = uv*size, p = q; float z = cam.x;
  for(int i=0;i<8;i++){ float k=d(p); p = center + (q-center+vec2(cam.y,-cam.z)*k)*(1.-z*k); }
  float a = cut ? texture(mask, p/size).r : 1.; if(a<=.001) discard;
  color = vec4(sharp(p), a); place = vec4(p/size, d(p), a);
}`;
  const HEAD = `#version 300 es
precision highp float; in vec2 uv; layout(location=0) out vec4 color;
uniform sampler2D _img, _place, _mask; uniform vec2 out_size, center; uniform vec3 cam; uniform float t, seconds, seed;
#define PI 3.14159265
vec3 image(vec2 p){ return texture(_img, clamp(p, .0005, .9995)).rgb; }
vec4 place(vec2 p){ return texture(_place, clamp(p, .0005, .9995)); }
float depth(vec2 p){ return place(p).z; }
vec4 mask(vec2 p){ return texture(_mask, place(p).xy); }
float hash(float n){ return fract(sin(n*127.1+seed*3.7)*43758.5453); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031+seed*.013); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 hash2(vec2 p){ return vec2(hash(p), hash(p+57.31)); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+1.),f.x), f.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+17.; a*=.5; } return s; }
`;
  const HEAD2 = `#version 300 es
precision highp float; in vec2 uv; out vec4 color; uniform sampler2D _a, _b; uniform vec2 out_size; uniform float t, k;
#define PI 3.14159265
#define seed 1.
vec3 a(vec2 p){ return texture(_a, clamp(p, .0005, .9995)).rgb; }
vec3 b(vec2 p){ return texture(_b, clamp(p, .0005, .9995)).rgb; }
` + HEAD.slice(HEAD.indexOf('float hash(float n)'));
  // Hand-drawn words: the edges wobble a little, and they fade in and out.
  const WORDS = `#version 300 es
precision highp float; in vec2 uv; out vec4 color; uniform sampler2D words; uniform vec4 box; uniform float show; uniform vec2 out_size;
void main(){ vec2 p=(uv-box.xy)/box.zw; if(p.x<0.||p.y<0.||p.x>1.||p.y>1.) discard; vec4 c=texture(words,p); color=c*show; }`;
  const FINAL = `#version 300 es
precision highp float; in vec2 uv; out vec4 color; uniform sampler2D _img; uniform float t;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))+t)*43758.5453); }
void main(){ color = vec4(texture(_img, uv).rgb + (h(gl_FragCoord.xy)-.5)/255., 1); }`;

  class Engine {
    constructor(canvas, w = 1080, h = 1920) {
      canvas.width = w; canvas.height = h; this.w = w; this.h = h; this.canvas = canvas;
      const g = this.g = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
      if (!g || !g.getExtension('EXT_color_buffer_float')) throw new Error('This computer’s graphics driver can’t run the video engine.');
      const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
      this.layerP = this.program(LAYER); this.finalP = this.program(FINAL); this.cache = new Map(); this.blank = this.texture(new Uint8Array([255, 255, 255, 255]), 1, 1);
      this.wordsP = this.program(WORDS); this.scene = this.target(2); this.swap = this.target(1); this.a = this.target(1); this.b = this.target(1);
    }
    card() { const g = this.g, e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); }
    program(frag) {
      const g = this.g, p = g.createProgram(); for (const [k, s] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, frag]]) { const x = g.createShader(k); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); g.attachShader(p, x); }
      g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); const at = {}, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const u = g.getActiveUniform(p, i); at[u.name] = g.getUniformLocation(p, u.name); } return { p, at };
    }
    texture(src, w, h, kind) {
      const g = this.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v);
      g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
      if (kind === 'depth') g.texImage2D(g.TEXTURE_2D, 0, g.R16F, w, h, 0, g.RED, g.FLOAT, src); else if (src instanceof Uint8Array) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, src); else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, src); return t;
    }
    target(n) {
      const g = this.g, f = g.createFramebuffer(), ts = []; g.bindFramebuffer(g.FRAMEBUFFER, f);
      for (let i = 0; i < n; i++) { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, i ? g.RGBA32F : g.RGBA16F, this.w, this.h); for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, i ? g.NEAREST : g.LINEAR], [g.TEXTURE_MAG_FILTER, i ? g.NEAREST : g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, t, 0); ts.push(t); }
      g.drawBuffers(ts.map((_, i) => g.COLOR_ATTACHMENT0 + i)); if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) throw new Error('The graphics card ran out of room for the video engine.'); return { f, ts };
    }
    use(P, tex, set) { const g = this.g; g.useProgram(P.p); let i = 0; for (const [k, t] of Object.entries(tex)) if (P.at[k]) { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t || this.blank); g.uniform1i(P.at[k], i++); } for (const [k, v] of Object.entries(set)) { const u = P.at[k]; if (!u) continue; if (typeof v === 'boolean') g.uniform1i(u, v ? 1 : 0); else if (Array.isArray(v)) g['uniform' + v.length + 'f'](u, ...v); else g.uniform1f(u, v); } g.drawArrays(g.TRIANGLES, 0, 3); }
    // Checks an effect and gets it ready. A mistake in a new effect is reported here, before it can reach a video.
    compile(fx) { const key = fx.id + fx.glsl; if (!this.cache.has(key)) this.cache.set(key, this.program(HEAD + Object.entries(fx.params).map(([k, v]) => `uniform ${Array.isArray(v.default) ? 'vec' + v.default.length : 'float'} ${k};`).join('\n') + `\n#line 1\n${fx.glsl}\nvoid main(){ color = vec4(max(effect(uv), 0.), 1); }`)); return this.cache.get(key); }
    // Where the camera is at a moment. It eases, but it never fully stops, so it can carry on through a cut.
    camera(s, t) { if (s.still !== undefined) t = s.still; const c = s.camera, u = t / (s.seconds - 1 / s.fps), v = u < 0 ? 0 : u > 1 ? 1 : u * u * (3 - 2 * u), e = (1 - c.ease) * u + c.ease * v; return [c.zoom * e, c.drift * e, c.float * e * Math.sin(1.7 * t)]; }
    ready(fx) { return fx.kind === 'transition' ? this.change(fx) : this.compile(fx); }
    change(fx) { const key = fx.id + fx.glsl; if (!this.cache.has(key)) this.cache.set(key, this.program(HEAD2 + Object.entries(fx.params).map(([k, v]) => `uniform ${Array.isArray(v.default) ? 'vec' + v.default.length : 'float'} ${k};`).join('\n') + `\n#line 1\n${fx.glsl}\nvoid main(){ color = vec4(max(change(uv), 0.), 1); }`)); return this.cache.get(key); }
    // One moment of a cut: the picture going out, the one coming in, and how far along it is.
    blend(A, ta, B, tb, fx, set, k, t) {
      const g = this.g, P = this.change(fx), v = { k, t, out_size: [this.w, this.h] }; for (const [n, q] of Object.entries(fx.params)) v[n] = set?.[n] ?? q.default; const black = this.black ||= this.texture(new Uint8Array([0, 0, 0, 255]), 1, 1);
      if (A) this.draw(A, ta, false, this.a.f); if (B) this.draw(B, tb, false, this.b.f); g.bindFramebuffer(g.FRAMEBUFFER, null); g.drawBuffers([g.BACK]); g.viewport(0, 0, this.w, this.h); g.disable(g.BLEND); this.use(P, { _a: A ? this.a.ts[0] : black, _b: B ? this.b.ts[0] : black }, { ...v, screen: true });
    }
    // Words over whatever is on the canvas now. x and y are the middle of the box.
    words(w, y, show) { const g = this.g; g.bindFramebuffer(g.FRAMEBUFFER, null); g.drawBuffers([g.BACK]); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); this.use(this.wordsP, { words: w.tex }, { box: [0, y / this.h - w.h / this.h / 2, 1, w.h / this.h], show, screen: true }); g.disable(g.BLEND); }
    dim(k) { if (k >= 1) return; const g = this.g; g.bindFramebuffer(g.FRAMEBUFFER, null); g.drawBuffers([g.BACK]); g.enable(g.BLEND); g.blendFunc(g.ZERO, g.CONSTANT_COLOR); g.blendColor(k, k, k, 1); this.use(this.wordsP, { words: this.blank }, { box: [0, 0, 1, 1], show: 1, screen: true }); g.disable(g.BLEND); }
    clear() { const g = this.g; g.bindFramebuffer(g.FRAMEBUFFER, null); g.drawBuffers([g.BACK]); g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT); }
    drop(t) { if (t) this.g.deleteTexture(t); }
    draw(s, t, plain, into = null) {
      const g = this.g, cam = this.camera(s, t), out = [this.w, this.h]; g.viewport(0, 0, this.w, this.h); let cur = this.scene, other = this.swap;
      const run = after => { if (plain) return; for (const e of s.effects) { if ((e.after ?? s.layers.length - 1) !== after) continue; const P = this.compile(e.fx), set = { out_size: out, center: s.camera.center.map((v, i) => v / s.size[i]), cam: [cam[0], cam[1] / s.size[0], cam[2] / s.size[1]], t, seconds: s.seconds, seed: e.seed || 1 }; for (const [k, v] of Object.entries(e.fx.params)) set[k] = e.set?.[k] ?? v.default;
        g.bindFramebuffer(g.FRAMEBUFFER, other.f); g.disable(g.BLEND); this.use(P, { _img: this.scene.ts[0], _place: this.scene.ts[1], _mask: e.mask }, set);
        // Copy back, so the layer after this one lands on top of the effect.
        g.bindFramebuffer(g.READ_FRAMEBUFFER, other.f); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, cur.f); g.drawBuffers([g.COLOR_ATTACHMENT0, g.NONE]); g.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, g.COLOR_BUFFER_BIT, g.NEAREST); g.drawBuffers([g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1]); } };
      s.layers.forEach((l, i) => { g.bindFramebuffer(g.FRAMEBUFFER, cur.f); if (i) { g.enable(g.BLEND); g.blendFuncSeparate(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.ONE, g.ONE); } else g.disable(g.BLEND);
        this.use(this.layerP, { art: l.art, depth: l.depth, mask: l.mask }, { size: s.size, center: s.camera.center, cam, cut: !!l.mask }); g.disable(g.BLEND); run(i); });
      g.bindFramebuffer(g.FRAMEBUFFER, into); g.drawBuffers([into ? g.COLOR_ATTACHMENT0 : g.BACK]); this.use(this.finalP, { _img: this.scene.ts[0] }, { t, screen: !into });
    }
  }
  window.Engine = Engine;
})();
