// Lines follow the real mesh, including the drooped intake and both faces
// of a swept wing. All widths, relief and screw radii below are in metres.
export const helpers=`
  float srLine(float d,float w,float px){
    return (1.-smoothstep(max(0.,w-.56*px),w+.56*px,d))*min(1.,w/max(.5*px,.000001));
  }
  // The fillet has a physical width even when the lens can resolve
  // fractions of a millimetre. Filter both height and slope on minification.
  float srFillet(float offset,float radius,float px){
    float r=sqrt(radius*radius+px*px*.448);
    float d=offset/r;
    return exp(-d*d*1.147)*radius/r;
  }
  float srHash(vec2 p){
    vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
  }
  float srRound(vec2 p,vec2 r,float f){
    vec2 s=abs(p)-r+f;return length(max(s,0.))+min(max(s.x,s.y),0.)-f;
  }
  vec2 srBay(float x,float start,float end,float count){
    float pitch=(end-start)/count;
    return vec2(start+clamp(floor((x-start)/pitch),0.,count-1.)*pitch,pitch);
  }
  // Bulkheads and removable nose, pressure cabin, fuel and tail sections.
  // The nose and the tapered tail use wider, mostly uninterrupted pieces.
  vec2 srHull(float x){
    if(x<4.25)return x<1.935?vec2(1.02,.915):srBay(x,1.935,4.25,2.);
    if(x<8.675)return x<5.403?vec2(4.25,1.153):x<6.808?vec2(5.403,1.405):vec2(6.808,1.867);
    if(x<12.042)return x<10.7?vec2(8.675,2.025):vec2(10.7,1.342);
    if(x<16.47)return srBay(x,12.042,16.47,3.);
    if(x<22.005)return srBay(x,16.47,22.005,6.);
    if(x<25.88)return srBay(x,22.005,25.88,4.);
    if(x<29.34)return srBay(x,25.88,29.34,4.);
    return x<31.1?vec2(29.34,1.76):vec2(31.1,1.64);
  }
  vec2 srPod(float x){
    if(x<1.257)return x<.32?vec2(0.,.32):vec2(.32,.937);
    if(x<3.91)return x<2.112?vec2(1.257,.855):vec2(2.112,1.798);
    if(x<7.75)return x<5.26?vec2(3.91,1.35):srBay(x,5.26,7.75,2.);
    if(x<8.986)return x<8.84?vec2(7.75,1.09):vec2(8.84,.146);
    if(x<9.745)return x<9.69?vec2(8.986,.704):vec2(9.69,.055);
    return x<10.01?vec2(9.745,.265):vec2(10.01,.18);
  }
  float srSegment(vec2 p,vec2 a,vec2 b){
    vec2 h=b-a;
    return length(p-a-h*clamp(dot(p-a,h)/dot(h,h),0.,1.));
  }
  float srWalk(vec2 P){
    // The walk boundary is paint on the metal. It follows corrugations,
    // panel movement, scratches and joints, even at a grazing angle.
    float f=srSegment(P,vec2(16.76,.885),vec2(17.45,1.89));
    f=min(f,srSegment(P,vec2(17.45,1.89),vec2(18.72,2.486)));
    f=min(f,srSegment(P,vec2(18.72,2.486),vec2(27.462,2.539)));
    // Round the return at the back of the walkway.
    vec2 q=P-vec2(27.46,2.359);
    if(q.x>0.&&q.y>0.)f=min(f,abs(length(q)-.18));
    return min(f,srSegment(P,vec2(27.64,2.359),vec2(27.77,1.203)));
  }
`;
export const layup=`
  vec3 pt=srCoord;
  bool body=srStyle<.5,wing=srStyle>.5&&srStyle<1.5;
  bool pod=srStyle>1.5&&srStyle<2.5,fin=srStyle>2.5&&srStyle<3.5;
  bool hood=srStyle>3.5&&srStyle<4.5,spike=srStyle>4.5&&srStyle<5.5,nozzle=srStyle>5.5&&srStyle<6.5,cover=srStyle>6.5;
  float x=pt.x,y=abs(pt.y);
  vec2 pattern=pt.xy;
  vec2 lengths=vec2(1.),local=vec2(.5),draw=vec2(0.),panel=vec2(0.);
  float composite=0.,edgeWear=0.,joint=1.,heat=0.,walk=0.,flute=0.,inset=0.,outer=0.;
  float surround=0.,inlay=0.,prep=0.;
  if(body){
    float v=abs(srUV.y)-.1;
    pattern.y=sign(pt.y)*v;
    vec2 bay=srHull(x);
    float flange=srUV.x;
    // Continuous chine caps, then tapering sheets meeting their clips.
    float fore=1.-smoothstep(15.7,16.55,x);
    float cap=.024+.128*smoothstep(1.3,5.5,x);
    composite=fore*(1.-smoothstep(cap+.002,cap+.006,flange));
    edgeWear=fore*exp(-max(0.,flange)*136.);
    float lane=flange-cap;
    if(x<8.675||x>=29.34){
      // One broad sloping cheek. Measure the cap from the actual chine
      // to keep the seam continuous as the shoulder narrows at the nose.
      lengths=vec2(bay.y,2.19);
      local=vec2(x-bay.x,x<8.675?abs(lane):.24+flange);
      draw=vec2(1.,fore);
      // The cap ends at the last frame, so the tail cone is one sheet with one tone.
      panel=vec2(bay.x,x<8.675?step(0.,lane):1.);
    }else{
      float A=srUV.y>0.?1.186:1.077;
      float B=srUV.y>0.?1.702:1.623;
      float C=2.41;
      float start=v<A?0.:v<B?A:B;
      float end=v<A?A:v<B?B:C;
      if(v<A&&v>.427){start=.427;end=A;}
      else if(v<=.427){start=-.427;end=.427;}
      lengths=vec2(bay.y,end-start);local=vec2(x-bay.x,v-start);
      draw=vec2(1.);
      if(end==C&&v>B+.148){
        local.y=flange-cap;
        if(local.y<0.)local.y=-local.y;
        lengths.y=2.;draw.y=fore;
      }
      panel=vec2(bay.x,start);
    }
    joint=mix(.76,1.,smoothstep(9.,13.,x));
    // A soft compound contact darkening at the canopy sill.
    if(x>4.68&&x<8.498)surround=(1.-smoothstep(.51,.642,y))*smoothstep(4.68,5.4,x)*(1.-smoothstep(7.78,8.48,x));
  }else if(wing){
    vec2 bay=x<25.88?srBay(x,16.47,25.88,9.):srBay(x,25.88,30.8,5.);
    float width=y<4.?1.073:.926;
    float v=y<4.?y-1.846:y-5.2;
    lengths=vec2(bay.y,width);local=vec2(x-bay.x,mod(v,width));
    draw=vec2(1.);panel=vec2(bay.x,floor(v/width)+2.17);
    float d=srUV.x,t=abs(srUV.y)-.1;
    float land=min(.914,.64*(d+t));
    // Interleaved triangular panels at the wing leading edges.
    float u=y<4.?(y-1.861)*5.96422:(y-6.048)*6.06909;
    float wedge=1.-abs(fract(u)*2.-1.);
    float finger=(d-wedge*land)*.104;
    float lip=d-land;
    float zi=y<4.?9.:13.;
    bool inserts=u>=0.&&u<zi&&lip<.01;
    composite=1.-smoothstep(land,land+.006,d);
    edgeWear=exp(-max(d,0.)*43.);
    float nearLip=abs(lip)*.467;
    if(lip<.087){
      draw=vec2(1.,0.);
      float gap=inserts?min(nearLip,abs(finger)):nearLip;
      local=vec2(gap,.5);lengths=vec2(2.,1.);
      panel=vec2(floor(u),inserts?step(0.,finger):.33);
      inlay=inserts?step(finger,0.):0.;
      joint=.72;
    }
    // The ribs run with the airflow, disappearing into flat lands on
    // each individual box cover. Outer tips and elevons stay smooth.
    float landMask=smoothstep(.12,.528,lip)*(1.-smoothstep(27.64,28.11,x));
    vec2 flatZone=min(local,lengths-local);
    float swath=smoothstep(.028,.086,flatZone.x)*smoothstep(.028,.054,flatZone.y);
    float wave=cos(6.2831853*local.y*(y<4.?10.:9.)/width);
    flute=landMask*swath*(.83*wave+.17*(2.*wave*wave-1.));
    surround=(1.-smoothstep(.86,1.147,abs(y-4.217)))*smoothstep(18.49,19.1,x);
  }else if(pod){
    x=srUV.x;pattern=srUV;
    vec2 bay=srPod(x);
    float pitch=x<1.257?.73827427:x<7.75?.98436569:x<8.986?.73827427:.24609142;
    float t=abs(srUV.y);
    lengths=vec2(bay.y,pitch);
    local=vec2(x-bay.x,mod(t,pitch));panel=vec2(bay.x,floor(t/pitch));
    draw=vec2(1.,x>.32&&x<8.986?1.:0.);
    if(x<.32||x>8.986)panel.y=0.;
    edgeWear=exp(-x*87.);
    composite=(1.-smoothstep(.035,.18,x))*.41;
    heat=smoothstep(6.62,9.9,x);
    joint=x<.32?.61:1.;
    // The removable starter plate spans the joint between cowling halves.
    if(x>4.232&&x<4.996&&pt.z<-.86&&abs(pt.y)<.194){joint=0.;panel=vec2(4.614,3.);}
    surround=smoothstep(1.28,1.525,t)*(1.-smoothstep(1.62,2.35,t))*.66*smoothstep(.4,1.69,x);
  }else if(fin){
    // The rudder is a swept taper, with a distinct dielectric tip cap.
    float span=srUV.x,chord=srUV.y,w=4.824-2.47*span;
    float t=span*2.565;
    pattern=vec2(pt.x,pt.z);
    float h0=span<.181?0.:span<.915?.181:.915;
    float h1=span<.181?.181:span<.915?.915:1.;
    float u0=chord<.197?0.:chord<.797?.197:.797;
    float u1=chord<.197?.197:chord<.797?.797:1.;
    local=vec2((chord-u0)*w,(span-h0)*2.565);
    lengths=vec2((u1-u0)*w,(h1-h0)*2.565);
    draw=vec2(span>.915?0.:1.,1.);
    panel=vec2(span>.915?0.:u0,h0);
    composite=.58+.42*max(step(.915,span),1.-step(.197,chord));
    edgeWear=exp(-min(chord,1.-chord)*w*60.);
    surround=1.-smoothstep(0.,.147,t);joint=.741;
  }else if(cover){
    pattern=vec2(pt.x,sign(pt.y)*(abs(srUV.y)-.1));
    joint=0.;panel=vec2(floor(pt.x),sign(pt.y));
  }else if(hood){
    pattern.y=pt.y+sign(pt.y)*.69*(1.33-pt.z)*smoothstep(.0,.367,y);
    panel.x=floor(x*.456);
    joint=0.;
  }else if(spike){
    // Coordinates on a cone. Anchor to a single seam on the keel.
    float r=length(pt.yz);
    float phi=atan(pt.y,pt.z);
    pattern=vec2(x,phi*mix(.121,.48,smoothstep(-1.58,.254,x)));
    lengths=vec2(2.01,1.);local=vec2(x+1.504,.5);
    panel=vec2(-1.,0.);
    edgeWear=1.-smoothstep(-1.47,-1.1,x);composite=.97;joint=0.;
  }else{
    pattern=srUV*vec2(1.26,.452);
    local=pattern;lengths=vec2(1.26,.452);
    panel=vec2(14.,srSeed);
    heat=1.;outer=min(srUV.y,1.-srUV.y);
    edgeWear=exp(-outer*67.)+.55*smoothstep(.978,1.,srUV.x);
  }
  vec2 foot=max(fwidth(pattern),vec2(.000015));
  float px=clamp(min(foot.x,foot.y),.00001,.25);
  if((body||wing)&&srUV.y>0.){
    float s=srWalk(vec2(pt.x,y));
    walk=srLine(s,.023,clamp(fwidth(s),.00001,.3));
  }
  vec2 nearest=max(vec2(0.),min(local,lengths-local));
  vec2 sideDist=nearest+(1.-draw)*2.;
  vec2 aa=clamp(fwidth(nearest),foot*.48,foot*1.81);
  float gap=min(sideDist.x,sideDist.y);
  float seamPx=sideDist.x<sideDist.y?aa.x:aa.y;
  float land=srFillet(gap,.001647,seamPx)*joint;
  float lip=srFillet(gap-.00286,.001212,seamPx)*joint;
  float feathered=srFillet(gap,.00868,seamPx)*joint;
  float fade=1.-smoothstep(.006,.034,px);
  float joinery=1.-smoothstep(.004,.022,px);
  float tone=srHash(panel*vec2(1.864,12.81)+.2*srStyle+vec2(3.91,1.16)*step(.0,pt.y))-.5;
  if(body)tone*=smoothstep(0.,.32,y);
  tone*=hood?.092:spike?.031:1.;
  flute*=1.-smoothstep(.014,.055,foot.y);
`;
