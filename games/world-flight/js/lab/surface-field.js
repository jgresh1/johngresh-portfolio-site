// Signed scores in the fourth channel. Keeping scores and dings in the same
// tile as the metal grain uses the GPU's normal trilinear footprints, including
// on the underside of a curved part or during a moving close shot.
export function scoreMap(bytes,w,rand){
  const mask=new Float32Array(w*w),lim=w-1;
  const write=(x,y,v)=>{
    const i=(x&lim)+w*(y&lim);
    mask[i]=Math.max(-124,Math.min(122,mask[i]+v));
  };
  for(let i=0;i<1020;i++){
    const a=rand()>.3?(rand()-.5)*.22:rand()*Math.PI;
    const x=rand()*w,y=rand()*w,D=2+57*rand()**4;
    const ux=Math.cos(a),uy=Math.sin(a),scale=13+71*rand();
    const curvature=(rand()-.5)*.003;
    for(let j=0;j<D;j++){
      const b=curvature*j*(D-j),p=x+j*ux-uy*b,q=y+j*uy+ux*b;
      const h=scale*Math.sin(Math.PI*j/D);
      const X=Math.floor(p),Y=Math.floor(q),f=q-Y;
      write(X,Y,-(1-f)*h);write(X,Y+1,-f*h);
      write(X,Y-1,.62*(1-f)*h);write(X,Y+2,.62*f*h);
    }
  }
  for(let i=0;i<2033;i++){
    const x=Math.floor(rand()*w),y=Math.floor(rand()*w),r=rand();
    write(x,y,-108*r);write(x+1,y,.5*74*r);
  }
  for(let i=0;i<w*w;i++)bytes[4*i+3]=128+mask[i];
}

export const field=`
    vec2 gUV=vec2(factory.x+factory.y*.61,factory.z+factory.y*.29);
    vec4 toolSample=texture2D(shopMap,gUV*7.71);
    float grain=toolSample.b-.5;
    float flake=texture2D(shopMap,gUV*1.24).g-.5;
    float cloud=texture2D(shopMap,gUV*.068).r-.5;
    float brushed=texture2D(shopMap,gUV*vec2(9.1,.37)).r-.5;
    float skin=metalness;
    float wear=toolSample.a-.50196;
    float clean=abs(wear);
    #ifndef SHOP_ECONOMY
      vec2 crossUV=vec2(factory.y-.486*factory.x,factory.z*.716+.381*factory.x);
      vec4 blemish=texture2D(shopMap,crossUV*5.21+vec2(.11,.38));
      float hoarfrost=(texture2D(shopMap,crossUV*.0229).r-.5)*.54+cloud*.46;
      wear+=.63*(blemish.a-.50196);
      clean=abs(wear);
      float spot=smoothstep(.228,.482,hoarfrost+.19*flake);
      float stamp=smoothstep(.182,.409,clean);
      float loss=skin*.28*stamp;
      diffuseColor.rgb=mix(diffuseColor.rgb*(1.-spot*.056),vec3(.63,.58,.494),loss);
      diffuseColor.rgb+=(.081*clean+.087*wear)*(.23+skin);
      cloud=.36*cloud+.64*hoarfrost;
    #endif
    diffuseColor.rgb*=1.+.092*flake+.089*grain+.104*cloud+.049*brushed;
    float patina=-.19*clean+.021*cloud;
    float tool=wear;
    if(stock>14.5){
      // Leather and welting. Keep the larger grain in the highlights
      // without turning the dark leather into grey speckle.
      vec2 pebbleUV=vec2(factory.y+.333*factory.x,factory.z-.671*factory.x);
      float pebble=texture2D(shopMap,pebbleUV*2.314).r-.5;
      float crease=smoothstep(.12,.426,pebble+.21*flake);
      float wrinkle=texture2D(shopMap,pebbleUV*vec2(2.18,.111)).g-.5;
      diffuseColor.rgb*=.968+.205*pebble+.319*cloud-.167*crease+.202*wrinkle;
      patina+=.097*pebble+.23*crease+.131*cloud-.127*wrinkle;
      tool+=1.26*pebble-.95*crease+.78*wrinkle+.74*grain;
    }else if(stock>13.5){
      // Webbing. Ribbed edges and a pair of narrow stitched rows down
      // either side, with a coarser repeat along the length of the belt.
      float t=stockUV.x,v=stockUV.y;
      float alongBelt=sin(6.2831853*t*377.);
      float fiber=1.-smoothstep(.00019,.00101,length(fwidth(factory)));
      float selvedge=1.-smoothstep(.041,.081,min(v,1.-v));
      float stitch=(1.-smoothstep(.003,.018,abs(min(v,1.-v)-.108)))*smoothstep(-.38,-.12,alongBelt);
      float strand=cos(6.2831853*(v*54.+.087*alongBelt));
      diffuseColor.rgb*=.943-.28*selvedge+fiber*(.15*strand+.121*alongBelt)+.188*flake;
      diffuseColor.rgb+=vec3(.066,.071,.069)*stitch;
      patina+=.124*flake+.082*strand*fiber;
      tool+=fiber*(1.56*strand+alongBelt)+1.13*stitch;
    }else if(stock>12.5){
      // Pressed flame tube. Each port has a narrow burnished return and a
      // heat halo in the web just outboard of its lip.
      float v=stockUV.x;
      float hotRing=1.-smoothstep(.46,.756,v);
      float halo=smoothstep(.414,.69,v)*(1.-smoothstep(.67,.985,v));
      float streak=texture2D(shopMap,gUV*vec2(2.21,.33)).b-.5;
      diffuseColor.rgb*=mix(vec3(1.17,.99,.879),vec3(.625,.562,.644),halo*(.84+.46*cloud));
      diffuseColor.rgb*=1.-.26*hotRing+.22*streak+.247*cloud+.21*flake;
      patina+=.072*hotRing+.094*halo+.123*cloud;
      tool+=.67*halo+1.67*flake+streak;
    }else if(stock>11.5){
      // Sheet stock and pressed structural members. Independent rolls on
      // the two faces keep a diagonal gusset from looking like a cylinder.
      vec2 sheet=vec2(factory.x+.335*factory.y,factory.z-.748*factory.y);
      float satin=texture2D(shopMap,sheet*vec2(.158,8.137)).r-.5;
      float fold=texture2D(shopMap,sheet*vec2(.034,.271)).g-.5;
      diffuseColor.rgb*=1.+.109*satin+.097*fold+.122*cloud;
      patina+=.109*satin+.075*fold+.042*flake;
      tool+=satin*.68+.54*wear;
    }else if(stock>10.5){
      // Tough, slightly pebbled primer and stove enamel. Exposed chip
      // edges are glossier than the paint surrounding them.
      float chip=smoothstep(.211,.397,clean+.051*grain);
      float skinRoll=texture2D(shopMap,gUV*2.456).g-.5;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.398,.323),chip*.514);
      diffuseColor.rgb*=1.+.084*skinRoll+.142*cloud;
      patina+=.083*skinRoll-.103*chip;
      tool+=skinRoll+.32*flake-.44*chip;
    }else if(stock>9.5){
      // Fabric-reinforced cell wall. Weft and warp roll over each other
      // underneath the rubberised coating, at a much coarser pitch than wire.
      vec2 q=vec2(factory.x+.32*factory.y,factory.z+.355*factory.y)*vec2(572.,588.);
      vec2 wave=cos(6.2831853*q);
      float cover=1.-smoothstep(.1,.61,max(fwidth(q.x),fwidth(q.y)));
      float weave=mix(wave.x,wave.y,.5+.5*sin(3.14159*q.x)*sin(3.14159*q.y))*cover;
      diffuseColor.rgb*=1.+.115*weave+.158*flake+.167*cloud;
      patina+=.087*weave+.114*grain+.061*flake;
      tool+=weave*1.06+.93*grain;
    }else if(stock>8.5){
      // A thin brown oxide in the unpolished areas of the copper alloys.
      float bloom=smoothstep(-.064,.423,cloud+.62*flake-.31*brushed);
      vec3 ion=mix(vec3(1.045,1.029,1.015),vec3(.726,.637,.676),bloom);
      diffuseColor.rgb*=ion*(1.+.094*grain);
      patina+=.155*bloom-.045+.074*brushed;
      tool+=.72*brushed+.61*flake;
    }else if(stock>7.5){
      // A ground working face with cross-grain burnishing at the contact patch.
      float grind=texture2D(shopMap,gUV*vec2(.275,10.43)).r-.5;
      float track=1.-smoothstep(.005,.013,abs(factory.z-.096)+.002*cloud);
      diffuseColor.rgb*=.891+.194*track+.133*grind;
      patina+=.086*grind-.089*track;
      tool+=.74*grind;
    }else if(stock>6.5){`;
