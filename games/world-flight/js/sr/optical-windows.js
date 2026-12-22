// Recessed light traps, curved glazing and clamping frames on the three
// types of camera window. All four faces share a mitre. Return the gasket
// into the cut, so the glowing backdrop never shows through a frame.
import {T,mix,PI,TAU,cos,sin,sides,bodyZ,vec} from './shape.js';
import {flushHead} from './retainers.js';

export function opticalWindow(b,g,kind,s=0){
  const star=kind==='stellar',split=kind==='nose',face=star?1:-1;
  const [x0,x1,y0,y1]=star?[8.967,9.475,-.191,.191]:split?[3.062,3.437,Math.min(0,s*.735),Math.max(0,s*.735)]:
    [10.041,10.447,Math.min(s*.61,s*1.05),Math.max(s*.61,s*1.05)];
  const centerX=(x0+x1)*.5,centerY=(y0+y1)*.5;
  const p=(u,v,z=0,e=0)=>{
    const x=mix(x0-e,x1+e,u);
    const y=mix(!split||y0?y0-e:0,!split||y1?y1+e:0,v);
    return [x,y,bodyZ(x,y,face)+z*face];
  };
  const n=b.flight?8:b.lite?14:22;
  b.grid(g,b.flight?'haze':'glazing',n,split?n*2:n,(u,v)=>p(u,v,-.0031));
  const offset=star?.023:.019;
  for(let k=0;k<4;k++){
    if(split&&k===(s>0?2:3))continue;
    const along=(u,t,h)=>k<2?p(k,u,h,t):p(u,k-2,h,t);
    const steps=split&&k<2?n*2:n;
    const band=(name,a,c,h,H)=>b.grid(g,name,steps,1,(u,v)=>along(u,mix(a,c,v),mix(h,H,v)));
    band('lipSeal',-.016,.002,-.0036,.0058);
    band('seal',-.013,-.009,.00035,.0033);
    band(star?'keeper':'lockRing',-.009,-.005,.0033,.0052);
    band('plateLip',-.005,.0018,.0052,.0059);
    band('surround',.0018,offset,.0059,.0038);
    band('joint',offset,offset+.003,.0038,-.00008);
    band('rimDark',-.017,-.018,-.003,-.017);
    band('graphite',-.018,.015,-.017,-.022);
    if(b.flight)continue;
    const length=k<2?y1-y0:x1-x0, count=Math.round(length/(b.lite?.116:.067));
    for(let j=0;j<count;j++){
      const at=(j+.5)/count;
      const P=along(at,offset*.501,.0053);
      const [x,y]=P;
      const normal=vec(bodyZ(x-.002,y,face)-bodyZ(x+.002,y,face),
        bodyZ(x,y-.002,face)-bodyZ(x,y+.002,face),.004).multiplyScalar(face).normalize();
      flushHead(b,g,P,normal.toArray(),.00389,(j*2.366+k*.47+1.336)*centerX,'mag');
    }
    if(!star&&!split){
      // Matte conical baffle around each oblique lens. Leave the exit
      // pupil open through the centre and cover the bright wing skin.
      const q=(u,v,d=0)=>{
        const a=along(u,-.011,-.012);
        const x=a[0]-centerX,y=a[1]-s*.847;
        const r=.176/Math.hypot(x,y);
        return [mix(a[0],centerX+x*r,v),mix(a[1],s*.847+y*r,v),mix(a[2],-.294+y*r*s*.369,v)+d];
      };
      b.grid(g,'blackPaint',18,4,(u,v)=>q(u,v));
      b.grid(g,'inspection',18,1,(u,v)=>q(u,.38+.041*v,-.0017));
      b.grid(g,'joint',18,1,(u,v)=>q(u,.441+.013*v,-.0028));
      b.grid(g,'joint',18,1,(u,v)=>q(u,1,.061*v));
    }
  }
  if(!star&&!split&&!b.flight){
    const Y=s*.865;
    // Cover the annular gap just behind the objective barrel.
    b.grid(g,'graphite',1,48,(u,v)=>{
      const r=.126+.061*u;
      return [centerX+cos(v*TAU)*r,Y+sin(v*TAU)*r*.914,-.275+s*sin(v*TAU)*r*.411];
    },true);
  }
}

// The camera, oblique pair and tracker share the same lens stock.
// The aperture is recessed behind two surfaces so apparent depth and
// highlight separation change with the viewing angle.
export function opticalCoating(b){
  const m=new T.MeshStandardMaterial({color:0x327471,metalness:.684,roughness:.102,transparent:true,opacity:.469,side:T.DoubleSide,depthWrite:false});
  m.name='Front optical coating';m.forceSinglePass=true;
  if(b.lite)return m;
  m.customProgramCacheKey=()=> 'sr-dual-lens-54';
  m.onBeforeCompile=sh=>{
    sh.vertexShader=sh.vertexShader.replace('#include <common>','varying float aperture;\n#include <common>')
      .replace('#include <begin_vertex>','#include <begin_vertex>\naperture=uv.x;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','varying float aperture;\n#include <common>')
      .replace('#include <opaque_fragment>',`
        float angle=abs(dot(normal,normalize(vViewPosition)));
        float hue=smoothstep(.64,.99,angle);
        float thickness=1.-smoothstep(.0,.378,aperture);
        vec3 tint=mix(vec3(.133,.063,.28),vec3(.017,.135,.104),hue);
        tint=mix(tint,vec3(.018,.052,.127),.52*thickness);
        outgoingLight=outgoingLight*vec3(.627,.812,.901)+tint*(.176+.383*(1.-angle));
        diffuseColor.a=.303+.142*thickness+.374*(1.-angle);
        #include <opaque_fragment>`);
  };
  return m;
}

export function lensStack(b,g,r){
  const n=b.lite?34:58;
  const spun=(key,pts)=>b.lathe(g,key,pts.map(([x,y])=>[x*r,y*r]),n);
  spun('blackPaint',[[-.31,.813],[-.277,.79],[-.246,.765],[-.205,.762],[-.205,.674]]);
  spun('glass',[[-.536,.473],[-.475,.325],[-.449,.187],[-.441,.0001]]);
  spun('joint',[[-.55,.611],[-.42,.542],[-.392,.479],[-.36,.384],[-.334,.379],[-.337,.293],[-.414,.234],[-.446,.156],[-.407,.001]]);
  if(!b.lite){
    for(let j=0;j<12;j++){
      const at=(u,v,dx=0)=>{
        const a=(j+v+u*.88)*TAU/12;
        const rr=mix(.352,.757,u);
        return [r*(-.311+.109*u+dx),r*rr*cos(a),r*rr*sin(a)];
      };
      b.grid(g,j%2?'graphite':'surround',5,4,(u,v)=>at(u,v));
      b.grid(g,'mag',6,1,(u,v)=>at(u,.034*v,.004));
    }
    for(let j=0;j<6;j++)spun(j%2?'joint':'rimDark',[[-.174-.018*j,.756-.008*j],[-.163-.018*j,.762-.008*j],[-.172-.018*j,.769-.008*j]]);
    spun('coating',[[-.189,.799],[-.166,.703],[-.148,.595],[-.127,.404],[-.111,.206],[-.105,.00001]]);
    spun('keeper',[[-.119,.825],[-.113,.818],[-.109,.811]]);
  }
  spun('coating',[[-.059,.851],[-.037,.756],[-.015,.614],[.002,.482],[.013,.347],[.02,.2],[.023,.101],[.025,.0001]]);
}
