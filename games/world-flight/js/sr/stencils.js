import {T} from './shape.js';

// One red channel for the whole aircraft. Values are paint coverage,
// carried by the skin itself even on a moving hatch or exhaust petal.
const width=1024,height=2048;
const marks={
  turn:[768,0,256,264],
  crew:[780,622,232,766],
  rescue:[0,960,720,444],
  warning:[0,1410,610,207],
  opposite:[0,1624,576,264],
  seat:[632,1422,384,360],
  optics:[632,1802,384,176],
  hot:[0,1912,512,80],
  engine:[771,286,250,144],step:[771,452,250,72],hold:[771,534,250,72]
};
const frame=key=>'vec4('+marks[key].map(x=>x+'.').join(',')+')';
function service(c){
  const draw=(key,fn)=>{
    const [x,y,w,h]=marks[key];
    c.save();c.translate(x,y);
    c.beginPath();c.rect(0,0,w,h);c.clip();
    c.fillStyle=c.strokeStyle='#fff';c.lineWidth=4;
    c.textBaseline='alphabetic';c.textAlign='center';
    fn(w,h);c.restore();
  };
  function legend(title,second,last,outline=false){
    return (w,h)=>{
      c.scale(w/576,h/264);
      if(outline)c.strokeRect(17,9,542,246);
      c.font='bold 77px Arial';c.fillText(title,288,84,496);
      c.fillRect(37,104,502,4);
      c.font='bold 38px Arial';c.fillText(second,288,165,488);c.fillText(last,288,224,491);
    };
  }
  draw('rescue',(w,h)=>{
    c.lineWidth=5;c.textAlign='center';
    c.strokeRect(34,15,652,405);
    c.fillRect(34,232,652,4);
    c.font='900 151px Georgia,serif';c.fillText('RESCUE',w/2,155,482);
    c.font='bold 61px Arial';c.fillText('CANOPY JETTISON',w/2,217,463);
    c.font='bold 65px Arial';c.fillText('PUSH BUTTON TO OPEN DOOR',w/2,316,611);
    c.fillText('PULL T-HANDLE OUT',w/2,390,561);
    // Thin stencil ties leave the smaller lettering uninterrupted.
    for(const x of [157,235,356,402,519])c.clearRect(x,39,3,121);
    for(const x of [66,189,351,538,658]){
      c.clearRect(x,10,4,10);c.clearRect(x,416,4,9);
    }
  });
  draw('turn',(w,h)=>{
    c.lineWidth=7;
    for(let i=0;i<2;i++){
      c.save();c.translate(w/2,114);c.rotate(i*Math.PI);
      c.beginPath();c.arc(0,0,79,-2.31,-.91);c.stroke();
      c.beginPath();c.moveTo(57,-55);c.lineTo(30,-67);c.lineTo(42,-83);c.closePath();c.fill();c.restore();
    }
    c.font='bold 30px Arial';c.textAlign='center';c.fillText('OPEN',128,246,104);
  });
  draw('opposite',legend('RESCUE','EMERGENCY ENTRANCE','CONTROL ON OTHER SIDE',true));
  draw('optics',legend('CAUTION','CAMERA ACCESS','KEEP CLEAR'));
  draw('warning',()=>{
    c.font='bold 37px Arial';c.fillText('WARNING',305,38,299);
    c.font='bold 32px Arial';c.fillText('PRESSURIZED COMPARTMENT',305,80,540);
    c.fillText('EXTERNAL EMERGENCY',305,122,511);
    c.fillText('CANOPY RELEASE',305,161,416);
    c.fillRect(140,180,330,3);
  });
  draw('seat',()=>{
    c.lineWidth=10;c.beginPath();c.moveTo(24,30);c.lineTo(360,30);c.lineTo(192,329);c.closePath();c.stroke();
    c.textAlign='center';c.font='bold 47px Arial';c.fillText('DANGER',192,91,203);
    c.fillRect(91,106,202,5);
    c.font='bold 30px Arial';c.fillText('EJECTION',192,149,164);c.fillText('SEAT',192,186,116);
    c.fillRect(146,201,92,4);c.fillRect(181,218,22,5);
  });
  draw('engine',()=>{
    for(const [i,k]of [...'359'].entries()){
      c.save();c.translate(49+i*76,73);c.scale(.81,1);
      c.font='900 141px Arial';c.textBaseline='middle';
      c.fillText(k,0,5);c.clearRect(-2,-62,5,134);c.restore();
    }
  });
  for(const [key,t]of [['step','NO STEP'],['hold','NO HOLD']])draw(key,(w,h)=>{
    c.font='bold 67px Georgia,serif';c.textBaseline='middle';
    c.fillText(t,w/2,h*.547,w-20);
    for(const x of [59,101,187,221])c.clearRect(x,6,2,h-12);
  });
  // The crew legend on the right nose door of 17972. Only the two
  // lines legible in the museum photograph are reproduced here.
  draw('crew',(w,h)=>{
    c.translate(w,0);c.rotate(Math.PI/2);
    c.textAlign='left';c.textBaseline='middle';
    c.font='900 81px Georgia,serif';
    for(const [role,name,y]of [['PILOT','MAJ JIM HALSELL',68],['RSO','MAJ TOM FUHRMAN',165]]){
      c.fillText(role,12,y,145);c.fillText(name,172,y,582);
      for(const x of [31,95,248,302,399,561,614,712])c.clearRect(x,y-34,2,77);
    }
  });
  draw('hot',(w,h)=>{
    c.textBaseline='middle';c.font='bold 68px Arial';c.fillText('CAUTION     HOT',w/2,h*.52,w-28);
  });
}
export function stencils(){
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const w=768,h=192,c=canvas.getContext('2d',{willReadFrequently:true});
  c.fillStyle='#fff';c.textBaseline='middle';c.textAlign='center';
  for(const [i,text,f] of [[0,'NO STEP',144],[2,'GROUND   SERVICE',112],[3,'JP-7 ONLY',140],[4,'DANGER   INTAKE',107]]){
    c.font='bold '+f+'px Arial';c.fillText(text,w/2,(i+.54)*h,w-39);
  }
  // Hand-lettered block digits with chamfered corners on the turns.
  const digits={
    1:[[11,24],[39,0],[58,0],[58,109],[36,109],[36,27],[11,48]],
    7:[[1,0],[76,0],[76,19],[34,109],[10,109],[52,20],[1,20]],
    9:[[0,13],[13,0],[62,0],[75,13],[75,95],[61,109],[13,109],[0,96],[0,81],[22,81],[22,90],[53,90],[53,66],[13,66],[0,53]],
    2:[[0,14],[14,0],[61,0],[75,14],[75,44],[22,79],[22,89],[75,89],[75,109],[0,109],[0,69],[53,34],[53,19],[22,19],[22,31],[0,31]]
  };
  for(const [i,k]of [...'17972'].entries()){
    c.save();c.translate(40+i*143,h+22);c.scale(1.503,1.35);
    c.beginPath();for(const [x,y]of digits[k])c.lineTo(x,y);
    c.closePath();
    if(k==='9')c.rect(22,19,31,28);
    c.fill('evenodd');c.restore();
  }
  service(c);
  const px=c.getImageData(0,0,width,height).data;
  const mask=new Uint8Array(width*height);
  const length=px.length;
  for(let i=0,j=3;j<length;i++,j+=4)mask[i]=px[j];
  const tile=new T.DataTexture(mask,width,height,T.RedFormat);
  tile.name='SR-71 / flush stencils';tile.anisotropy=8;
  tile.flipY=true;tile.generateMipmaps=true;
  tile.magFilter=T.LinearFilter;tile.minFilter=T.LinearMipmapLinearFilter;
  tile.needsUpdate=true;
  return tile;
}

export const spray=`
  vec2 lettering=vec2(3.);
  float legendRow=0.;
  float stripes=walk;
  if(wing&&srUV.y>0.){
    float station=x<21.348?19.74:x<24.37?23.091:25.58;
    float spanY=2.812,scaleX=.28;
    if(y>4.){
      float markX=x<27.424?26.6:27.56;
      station=markX+.34;spanY=5.463;scaleX=.26;
      vec2 bar=abs(vec2(x-station,y-5.342));
      stripes=srLine(bar.x,.34,foot.x)*srLine(bar.y,.015,foot.y);
    }
    lettering=vec2((x-station)*(-sign(pt.y))/scaleX,(spanY-y)/.073);
  }else if(fin){
    float spanTag=srUV.x,side=sign(pt.y);
    bool outside=abs(pt.y)<(.092+spanTag*2.565)*.268;
    if(outside&&spanTag>.57){
      lettering=vec2((srUV.y-.532)*side/.305,(spanTag-.741)/.074);legendRow=1.;
    }else if(outside&&spanTag<.431){
      lettering=vec2((srUV.y-.264)*side/.065,(spanTag-.216)/.026);legendRow=2.;
    }
  }else if(body&&srUV.y>0.&&pt.x>10.919&&pt.x<12.109&&y<.387){
    // Pale borders and the red guide remain on the fixed shoulders.
    vec2 d=abs(vec2(pt.x-11.523,pt.y));
    float side=srLine(d.x,.535,foot.x);
    stripes=side*srLine(abs(d.y-.324),.015,foot.y);
    float frame=max(side*srLine(abs(abs(d.y-.324)-.026),.0056,foot.y),
      srLine(abs(d.x-.548),.0051,foot.x)*srLine(d.y,.354,foot.y));
    coating=mix(coating,vec3(.407,.391,.337)*(.938+.283*wear),frame*(1.-.429*chip));
  }else if(hood&&pt.x>11.003&&pt.x<12.043&&y<.278){
    float scorer=smoothstep(.05,.209,ox.g)*smoothstep(11.048,11.881,pt.x);
    coating+=vec3(.017,.014,.012)*scorer;
    rough-=.047*scorer;
  }else if(pod&&x<1.256){
    lettering=vec2((x-.676)*(-sign(srUV.y))/.383,(1.345-abs(srUV.y))/.073);legendRow=4.;
  }
  vec4 rect=vec4(0.,legendRow*192.,768.,192.);
  vec3 dye=legendRow>1.5&&legendRow<3.5?vec3(.423,.393,.296):vec3(.229,.031,.025);
  if(body&&srUV.y>0.&&x<10.92){
    float side=-sign(pt.y);
    if(x>5.43&&x<7.72){
      if(y>.756){
        rect=pt.y<0.?${frame('rescue')}:${frame('opposite')};
        lettering=vec2((x-6.005)*side/.318,(.865-y)/.168);
      }else if(abs(x-6.012)<.149||abs(x-7.294)<.143){
        rect=${frame('warning')};
        lettering=x<6.7?vec2((x-6.012)*side/.255,(.633-y)/.080):vec2((x-7.294)*side/.217,(.591-y)/.078);
      }else{
        rect=${frame('turn')};
        float turn=x<6.?5.629:x<6.738?6.518:x<7.338?6.976:7.603;
        lettering=vec2((x-turn)*side/.1,((x<6.7?.567:.497)-y)/.08);
        dye=vec3(.358,.063,.038);
      }
    }else{
      rect=${frame('optics')};
      lettering=x<5.?vec2((x-3.819)*side/.158,(.654-y)/.061):vec2((x-10.733)*side/.166,(1.131-y)/.072);
    }
  }else if(body&&srUV.y<0.&&x>8.117&&x<10.274&&pt.y>0.&&y<.399){
    rect=${frame('crew')};
    // This part of the atlas is quarter turned. Coordinates are in
    // the unrotated leaf, so the paint swings down with the mechanism.
    lettering=vec2((y-.205)/.237,(x-9.186)/1.311);
    dye=vec3(.349,.053,.034);
    vec2 grid=vec2((x-8.276)/.036,(y-.211)/.031);
    vec2 star=grid-round(grid-vec2(.0,.5))-vec2(.0,.5);
    float shape=min(length(star),.082+min(abs(star.x),abs(star.y))*.71+length(star)*.414);
    float fade=smoothstep(.002,.027,px);
    float dots=srLine(shape,.218,px/.034);
    float stamp=srLine(abs(grid.x),2.45,px/.036)*srLine(abs(grid.y),3.91,px/.031);
    coating=mix(coating,vec3(.326,.278,.206),stamp*mix(dots,.139,fade)*(.764-.37*chip));
  }else if(hood&&x>6.255&&x<7.721&&y<.461&&pt.z>.655&&gl_FrontFacing==(pt.y<0.)){
    // The panel behind each side window is mapped from roof to sill.
    bool pilot=x<6.738;
    float u=pilot?(x-5.455)/1.283:(x-6.861)/.911;
    rect=${frame('seat')};
    lettering=vec2(((pilot?.761:.807)-u)*sign(pt.y)/.179,(.708-srUV.y)/.222);
    dye=vec3(.273,.031,.027);
  }else if(nozzle&&abs(srSeed-(pt.y>0.?3.:2.))<.1){
    rect=${frame('hot')};
    lettering=vec2((.36-srUV.x)/.19,(srUV.y-.5)*1.966/.204)*sign(pt.y);
    dye=vec3(.495,.451,.371);
  }
  float words=0.;
  if(max(abs(lettering.x),abs(lettering.y))<.5){
    vec2 uvTag=(rect.xy+(.5+lettering*vec2(1.,-1.))*rect.zw)/vec2(${width}.,${height}.);
    words=texture2D(srLetters,vec2(uvTag.x,1.-uvTag.y)).r;
    // Reduce atlas bleed beyond the coarsest readable mip level.
    float readable=1.-smoothstep(.042,.338,max(fwidth(lettering.x),fwidth(lettering.y)));
    float weathering=.984-.19*chip-.114*clamp(wash+fleck,-.08,.6);
    // The spray shares the texture of the substrate. Keep the original
    // lettering legible at distance and reveal flecks under magnification.
    #ifndef SR_LIGHT
      vec2 grainUV=pattern*vec2(13.314,12.091)+seedShift;
      vec4 scuff=texture2D(srPatina,grainUV)-.50196;
      vec4 dustInk=texture2D(birdGrain,pattern*vec2(5.8,8.21))-.50196;
      float lift=smoothstep(.264,.592,scuff.b+.81*dustInk.b+.213*streak);
      float worn=smoothstep(.032,.349,scuff.a+.64*dustInk.a+.107*ox.r);
      float chalk=smoothstep(.21,.641,-dustInk.b-scuff.b);
      weathering*=clamp(.943-.376*lift-.694*worn+.067*chalk+.167*scuff.r,.164,1.);
      words*=mix(smoothstep(.036,.88,words+scuff.b*.226),1.,smoothstep(.0004,.0021,px));
    #endif
    words*=readable*weathering*(1.-smoothstep(.476,.499,max(abs(lettering.x),abs(lettering.y))));
  }
  float paint=stripes*(1.-.452*chip);
  vec3 paintTone=vec3(.212,.019,.017);
  coating=mix(coating,paintTone*(.867+weather*.504+.274*wear),paint);
  coating=mix(coating,dye*(.859+weather*.471+.228*wear),words);
  paint=max(paint,words);
`;


// Screen-print on the shell itself, so the letters do not lift off a
// curved elbow or remain in space when a cover is removed.
export const engineInk=`
  if(firePath.x<-.5){
    vec2 localMark=vec2(4.);
    vec4 stampRect=${frame('engine')};
    float X=factory.x,side=-sign(factory.y);
    float theta=atan(factory.z,abs(factory.y)+.0000001);
    float rad=length(factory.yz);
    vec2 uvShell=firePath.x> -1.5?factory.yz:vec2(X,theta*.61);
    vec3 chalk=vec3(.619,.562,.438);
    vec3 cloudJ=texture2D(shopMap,uvShell*vec2(2.141,.849)).rgb-.5;
    vec3 nickJ=texture2D(shopMap,uvShell*vec2(5.66,4.51)).rgb-.5;
    float stainJ=smoothstep(.01,.469,cloudJ.g+nickJ.r*.472+.061*sin(X*71.));
    float polishJ=.51*cloudJ.x+.383*nickJ.g;
    if(firePath.x> -1.5){
      // Crown of the stationary guide vane hub.
      localMark=vec2(-factory.y/.192,factory.z/.094);
      if(X>.019)localMark=vec2(3.);
      chalk=vec3(.353,.323,.26);
      float ridge=sin(rad*939.3)*(1.-smoothstep(.00014,.0026,fwidth(rad)));
      diffuseColor.rgb*=vec3(1.09,1.013,.931)*(.846+.137*stainJ+.096*ridge+.39*polishJ);
      diffuseColor.rgb+=vec3(.007)*smoothstep(.145,.185,rad);
    }else if(firePath.x> -2.5){
      localMark=vec2((X-2.401)*side/.183,(theta-.316)/.185);
      float seam=abs(X-2.72+.0021*cloudJ.g);
      float scaleLoss=1.-smoothstep(.004,.009,seam);
      float lipBurn=1.-smoothstep(.008,.061,seam);
      float tide=1.-smoothstep(.01,.124,abs(X-2.795));
      diffuseColor.rgb*=vec3(1.036,1.126,1.)*(.812+.29*stainJ+.24*polishJ-.17*tide);
      diffuseColor.rgb*=1.+.69*scaleLoss+.349*lipBurn;
    }else{
      // Each warning wraps the upper face of one of the six bleed ducts.
      float axis=1.04719755*floor(.5+theta/1.04719755);
      float arc=rad*sin(theta-axis);
      float along=side*(X-2.355);
      stampRect=along<0.?${frame('step')}:${frame('hold')};
      localMark=vec2((along+(along<0.?.115:-.136))/.198,(arc-.009)/.049);
      if(rad<.671+.059)localMark=vec2(3.);
      chalk=mix(vec3(.652,.531,.322),vec3(.352,.243,.087),.58*stainJ);
      float blueJ=smoothstep(.543,.716,rad);
      float traceJ=texture2D(shopMap,vec2(X*.21,arc*7.9)).g-.5;
      float tarnish=.723+.427*stainJ+.161*cloudJ.r+.512*traceJ+.179*nickJ.b;
      diffuseColor.rgb*=vec3(1.115,1.032,.928)*tarnish;
      diffuseColor.rgb+=vec3(.013,.006,.002)*pow(max(0.,1.-blueJ),1.55);
    }
    if(max(abs(localMark.x),abs(localMark.y))<.5){
      vec2 tag=(stampRect.xy+(.5+localMark*vec2(1.,-1.))*stampRect.zw)/vec2(1024.,2048.);
      float edgeMark=1.-smoothstep(.462,.493,max(abs(localMark.x),abs(localMark.y)));
      float coverage=edgeMark*texture2D(engineLetters,vec2(tag.x,1.-tag.y)).r;
      float erosion=texture2D(shopMap,uvShell*8.314).b;
      float markFade=clamp(.906-.43*stainJ+.413*polishJ-.44*smoothstep(.73,.984,erosion),.138,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,chalk,coverage*markFade);
    }
  }
`;
