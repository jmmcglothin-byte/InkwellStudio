/* The built-in effects. Each one gets the picture so far and returns the new color of one pixel.
   In the code: image(p), mask(p), depth(p), noise(p), fbm(p), hash(p), t for the time, and every setting by its name. */
window.EFFECTS = [
  { id: 'rain', name: 'Rain', about: 'Falling rain at one distance. Stack a far, a middle and a near one for depth.', params: { amount: { min: 0, max: 2, default: .65, about: 'How many drops' }, size: { min: .3, max: 6, default: 1, about: 'Bigger is closer to the camera' }, speed: { min: 200, max: 4000, default: 1800, about: 'Pixels per second' }, wind: { min: -.6, max: .6, default: -.14, about: 'Lean. Negative blows left' }, strength: { min: 0, max: 1, default: .3, about: 'Brightness' }, tint: { default: [.6, .63, .65], about: 'Color' } },
    glsl: `vec3 effect(vec2 uv){
  vec2 p = uv*out_size; p.x -= wind*p.y; float a = 0.;
  for(int k=0;k<3;k++){ float fk=float(k); float cw = 24.*size*(1.+.37*fk); float col = floor(p.x/cw + fk*.37); float r = hash(vec2(col, fk*17.+3.));
    float len = (30.+34.*hash(vec2(col,fk+9.)))*size; float gap = len*(5.5+9.*hash(vec2(col,fk+21.)))/max(amount,.01); float v = speed*(.85+.3*r);
    float y = p.y - v*t + r*9173.; float cell = floor(y/gap); if(hash(vec2(col+cell*13., fk))>.8) continue;
    float yy = fract(y/gap)*gap; float x = (fract(p.x/cw + fk*.37)-.2-.6*hash(vec2(cell,col+fk)))*cw; float along = yy/len;
    float body = smoothstep(0.,.25,along)*(1.-smoothstep(.75,1.,along))*step(along,1.); a += body*exp(-x*x/(.55*size*size))*(.5+.5*hash(vec2(col,cell+5.))); }
  return image(uv) + tint*strength*min(a,1.); }` },
  { id: 'splashes', name: 'Rain splashes', about: 'Drops landing: rings on wet ground, small spray elsewhere. The mask shows where the ground is wet.', params: { amount: { min: 0, max: 2, default: .65, about: 'How many' }, strength: { min: 0, max: 1, default: .6, about: 'Brightness' }, top: { min: 0, max: 1, default: .42, about: 'Where the ground starts, from the top' } },
    glsl: `vec3 effect(vec2 uv){
  vec4 pl = place(uv); vec2 q = pl.xy; if(q.y<top) return image(uv); float near = mix(.35,1.25,clamp((q.y-top)/(1.-top),0.,1.)); float a = 0.;
  for(int k=0;k<4;k++){ float fk=float(k); vec2 g = vec2(26.,44.)*(1.+.21*fk); vec2 w = q*g*vec2(1.,1.2)+fk*7.3; vec2 c0=floor(w);
    for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 c=c0+vec2(i,j); float ph=hash(c+fk*31.), n=floor(t/.62+ph), u=fract(t/.62+ph)/.68; if(u>1.||hash(c+n*7.1+fk)>amount*.42) continue;
      vec2 m=(c+.2+.6*hash2(c+n))/g/vec2(1.,1.2)-vec2(0); m-=fk*7.3/g/vec2(1.,1.2); vec2 d=(q-m)*vec2(1080.,1920.)/near; float wet=texture(_mask,m).r; float r=3.+26.*u, l=length(d*vec2(1.,2.7));
      a += wet*exp(-pow((l-r)/1.3,2.))*pow(1.-u,1.4)*.75; if(u<.4){ float v=u/.4; for(int s=0;s<3;s++){ float h=hash(c+float(s)*3.3+n); vec2 b=d-vec2((h-.5)*26.*v, -(12.+16.*h)*4.*v*(1.-v)); a += exp(-dot(b,b)/2.2)*(1.-v)*.8*(1.-.5*wet); } } } }
  return image(uv) + vec3(.6,.63,.65)*strength*min(a,1.); }` },
  { id: 'flash', name: 'Emergency lights', about: 'Two groups of lights already in the art take turns. The mask holds one group in red and the other in green, with a wide soft glow in blue.', params: { strength: { min: 0, max: 1, default: .45, about: 'How far they rise and fall' }, cycle: { min: .7, max: 6, default: 1.54, about: 'Seconds for one full turn. Never faster than 3 flashes a second' }, glow: { min: 0, max: 1, default: .35, about: 'Light spilling into the air' } },
    glsl: `float lv(float s){ return strength*(s>0. ? .55*s : 1.45*s); }
vec3 effect(vec2 uv){ vec3 c=image(uv); vec4 m=mask(uv); float s=tanh(2.2*sin(2.*PI*t/cycle))/tanh(2.2), a=lv(s), b=lv(-s);
  float lamp=max(c.r-max(c.g,c.b)-.02, 0.); vec3 L=vec3(.95*lamp,.05*lamp,.0);
  float hot=smoothstep(.75,1.,max(m.r,m.g)); L=mix(L, c*vec3(.95,.95,.72), hot*.6); c += L*(m.r*a+m.g*b)*1.05; return c+vec3(1.,.1,.12)*glow*m.b*max(m.r*a+m.g*b,0.); }` },
  { id: 'ripples', name: 'Puddle ripples', about: 'Reflections on wet ground shimmer. The mask shows where it is wet.', params: { strength: { min: 0, max: 1, default: .25, about: 'How strong' } },
    glsl: `vec3 effect(vec2 uv){ vec4 pl=place(uv); float w=texture(_mask,pl.xy).r; vec2 m=pl.xy*vec2(1449.,2576.); float a=strength*7.*min(1.,t*3.)*w;
  return image(uv+vec2(a*sin(m.y*.17+t*5.2+sin(m.x*.021)*2.), a*.6*sin(m.x*.06+m.y*.11-t*4.1))/vec2(1449.,2576.)); }` },
  { id: 'dust', name: 'Dust in a light beam', about: 'Fine specks, a few larger ones and rolling haze, only where the mask shows light.', params: { amount: { min: 0, max: 2, default: 1, about: 'How many specks' }, haze: { min: 0, max: 1.5, default: .7, about: 'Rolling haze' }, strength: { min: 0, max: 2, default: 1, about: 'Brightness' }, tint: { default: [1, .94, .8], about: 'Color of the light' } },
    glsl: `vec3 effect(vec2 uv){ vec3 c=image(uv); float m=mask(uv).r; float a=0.; vec2 q=place(uv).xy*vec2(1.,1.777);
  for(int k=0;k<4;k++){ float fk=float(k), n=mix(46.,13.,fk/3.); vec2 g=q*n+vec2(-.35,-.22)*t*(.5+.4*fk)+fk*5.1; vec2 i=floor(g), f=fract(g); vec2 o=.5+.32*sin(t*(.5+hash(i))+6.3*hash2(i+fk)); if(hash(i+fk*3.1)>amount*.55) continue;
    float r=mix(.045,.075,hash(i+9.)); float tw=.55+.45*sin(t*(1.1+1.5*hash(i+2.))+6.3*hash(i)); a+=exp(-pow(length(f-o)/r,2.))*tw*mix(.8,.5,fk/3.); }
  float h=fbm(q*4.+vec2(-.25,.12)*t)*.7+fbm(q*2.2-vec2(.13,-.08)*t)*.6-.6; return c*(1.+haze*h*m)+tint*strength*a*m; }` },
  { id: 'fog', name: 'Drifting fog', about: 'Slow haze that sits behind nearer things.', params: { strength: { min: 0, max: 1, default: .2, about: 'How thick' }, far: { min: 0, max: 1, default: .6, about: 'Things nearer than this stay clear' }, tint: { default: [.42, .5, .58], about: 'Color' } },
    glsl: `vec3 effect(vec2 uv){ vec2 q=uv*vec2(1.,1.777); float f=smoothstep(.3,.8,fbm(q*2.6+vec2(-.06,.015)*t)+.25*fbm(q*6.-vec2(.1,0.)*t)); return mix(image(uv), tint, strength*f*(1.-smoothstep(far*.5,far,depth(uv)))); }` },
  { id: 'flicker', name: 'Failing light', about: 'A light in the art dips and recovers unevenly. The mask shows what it lights. Never more than 3 dips a second.', params: { strength: { min: 0, max: 1, default: .5, about: 'How dark the dips go' }, rate: { min: .2, max: 3, default: 1.2, about: 'Dips a second' } },
    glsl: `vec3 effect(vec2 uv){ float k=t*rate, i=floor(k), f=fract(k); float dip=step(.35,hash(i+4.))*(.4+.6*hash(i+8.)); float w=.12+.3*hash(i+1.); float s=smoothstep(0.,.05,f)*(1.-smoothstep(w,w+.12,f)); return image(uv)*(1.-strength*dip*s*mask(uv).r); }` },
  { id: 'glitch', name: 'Signal glitch', about: 'Radio interference tears and shifts the picture for a moment.', params: { at: { min: 0, max: 10, default: 1, about: 'When it starts, in seconds' }, length: { min: .1, max: 2, default: .4, about: 'How long it lasts' }, strength: { min: 0, max: 1, default: .6, about: 'How violent' } },
    glsl: `vec3 effect(vec2 uv){ float u=(t-at)/length; if(u<0.||u>1.) return image(uv); float e=strength*sin(PI*u), k=floor(t*15.); float band=floor(uv.y*mix(14.,60.,hash(k))); float sh=(hash(vec2(band,k))-.5)*step(.55,hash(vec2(band,k+3.)))*.16*e; vec2 p=uv+vec2(sh,0.);
  vec3 c=vec3(image(p+vec2(.006*e,0.)).r, image(p).g, image(p-vec2(.006*e,0.)).b); return mix(c, vec3(hash(floor(uv*out_size/3.)+k)), .18*e*step(.8,hash(vec2(band,k+7.)))); }` },
  { id: 'vignette', name: 'Vignette', about: 'Darker corners.', params: { strength: { min: 0, max: .6, default: .28, about: 'How dark' } },
    glsl: `vec3 effect(vec2 uv){ float r=length((uv-.5)*2.)/sqrt(2.); float k=clamp((r-.35)/.65,0.,1.); return image(uv)*(1.-strength*k*k); }` }
];
