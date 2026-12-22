// Forward-hinged slipway and aft-facing bulkhead in the dorsal spine.
// The exposed strip at each side belongs to the fixed fuselage. The
// cover drops into the bay to become the ramp under the tanker boom.
import {T,vec,group,sides,mix,sin,cos,PI,TAU,circular,sample,step,bodyZ} from './shape.js';
import {flushHead} from './retainers.js';

const nose=11.005,aft=12.042,mid=(nose+aft)*.5,half=.277;
const anchor=[nose+.009,0,1.016];
const drop=.241;
const Z=.98;
function skin(x,y,h=0){return [x,y,bodyZ(x,y)+h]}

export function refuelDoor(b,root){
  const door=b.pivot(root,'Refuelling door',anchor,g=>{
    const p=(u,v,h=0)=>skin(mix(nose+.009,aft-.023,u),(2*v-1)*.269,h);
    b.grid(g,'hood',10,28,(u,v)=>p(u,v));
    b.grid(g,'forged',6,16,(u,v)=>p(u,v,-.009));
    for(const e of [0,1]){
      b.grid(g,'plateLip',1,20,(u,v)=>p(e,v,-.009*u));
      b.grid(g,'plateLip',8,1,(u,v)=>p(u,e,-.009*v));
      b.grid(g,'lockRing',14,1,(u,v)=>p(.01+.977*u,e+(1-2*e)*(.005+.012*v),.0012));
      if(!b.flight)for(let k=0;k<10;k++){
        const u=.041+.101*k,v=e?.963:.037;
        flushHead(b,g,p(u,v,.0007),[0,e?.5:-.5,1],.00475,k*1.36,'lockRing');
      }
    }
    if(!b.flight){
      // Contact wear in the direction of travel of the probe tip.
      for(let k=0;k<36;k++){
        const head=.313+.558*(.5+.5*sin(k*4.774)),length=.044+.081*(1+cos(k*7.318));
        const centre=.5+.286*cos(k*33.79),fall=.056*sin(k*27.01);
        b.grid(g,k%4?'plateLip':'lockRing',5,1,(u,v)=>p(mix(head,Math.min(.972,head+length),u),centre+u*fall+.00224*v*sin(PI*u),.00027));
      }
    }
  });
  const ledge=group(root,'Slipway rim');
  for(const d of sides){
    const rail=(u,v,h=0)=>skin(mix(nose-.022,aft+.022,u),d*(.267+.027*v),h);
    b.grid(ledge,'joint',16,3,(u,v)=>rail(u,v,-.00044));
    b.grid(ledge,'surround',16,4,(u,v)=>rail(u,.238+.679*v,.00194*sin(PI*v)));
    b.grid(ledge,'graphite',16,1,(u,v)=>rail(u,.245,-.013*v));
    if(!b.flight)for(let j=0;j<15;j++){
      const t=(j+.5)/15;
      flushHead(b,ledge,rail(t,.559,.00163),[0,.5*d,1],.0042,j*9.713,'lockRing');
    }
  }
  b.grid(ledge,'joint',1,22,(u,v)=>skin(aft-.024*u,(2*v-1)*half,-.0021));
  b.grid(ledge,'plateLip',1,22,(u,v)=>skin(aft-.012*u,(2*v-1)*half,.001));
  // Rounded deflector shields the forward hinge even at full stroke.
  b.grid(ledge,'surround',8,23,(u,v)=>skin(nose-.019+.062*u,(2*v-1)*.273,.002+.006*sin(u*PI*.7)));
  b.grid(ledge,'joint',1,22,(u,v)=>skin(nose+.042,(2*v-1)*.272,.007-.018*u));
  if(!b.flight){
    for(let i=0;i<11;i++){
      const y=(i-5)*.049;
      flushHead(b,ledge,skin(nose+.004,y,.006),[0,y*1.86,1],.00395,1.132*i);
    }
  }
  // A low-detail well still fills the opening on the in-flight model.
  const recess=b.flight?group(root,'Flight refuelling recess'):null;
  if(recess)receiver(b,recess);
  return {door,ledge,recess,update(p,v){
    door.rotation.y=drop*p.refuel;
    ledge.visible=door.visible;
    if(recess)recess.visible=door.visible&&p.refuel>.0001;
  }};
}

// A tapered throat in a machined annular casting. The face of the
// receptacle looks forward, recessed behind the path of the ramp.
export function receiver(b,g){
  const floor=.756;
  b.box(g,'forged',[mid,0,floor-.011],[1.042,.562,.022]);
  const lift=b.m.slipLamp=new T.MeshStandardMaterial({color:0xfad29a,emissive:0xffb761,emissiveIntensity:0,roughness:.201});
  lift.name='Receiver light';
  for(const s of sides){
    const y=.276*s;
    b.grid(g,'rimDark',13,2,(u,v)=>{
      const x=mix(nose,aft,u);
      return [x,y,mix(floor-.017,bodyZ(x,y)-.004,v)];
    });
    b.grid(g,'steel',11,2,(u,v)=>{
      const x=mix(nose,aft,u);
      return [x,.279*s,mix(floor-.009,bodyZ(x,y)-.016,v)];
    });
    if(!b.flight){
      for(let k=0;k<8;k++){
        const x=nose+.09+.123*k;
        b.bolt(g,[x,y,.994],[0,-s,0],.005,'keeper');
      }
      b.rod(g,'iron',[anchor[0],.224*s,anchor[2]],[anchor[0],.276*s,anchor[2]],.008,.009);
      b.rod(g,'steel',[anchor[0],.226*s,anchor[2]],[anchor[0],.266*s,anchor[2]],.011,.01);
      b.rod(g,'mag',[anchor[0],.266*s,anchor[2]],[anchor[0],.278*s,anchor[2]],.009,.009,6);
      // Power and control lines run up the outside of the slipway.
      const a=[11.553,.289*s,.818],c=[11.883,.286*s,.943];
      b.cover(g,'blackPaint',a,[.157,.035,.071],.008);
      b.loom(g,'sheath',[a,[11.682,.31*s,.818],[11.768,.312*s,.825],[11.816,.314*s,.911],c],.009,2);
      for(const x of [11.119,11.332,11.761,11.99]){
        b.join(g,'keeper',[x,.286*s,floor],[x,.286*s,1.009],.026,.014,[1,0,0]);
        b.bolt(g,[x,.301*s,.883],[0,s,0],.007);
      }
    }
    b.rod(g,'joint',[11.891,.28*s,.944],[11.891,.271*s,.944],.028,.027,18);
    b.rod(g,lift,[11.891,.271*s,.944],[11.891,.2705*s,.944],.021,.02,18);
  }
  b.grid(g,'iron',1,24,(u,v)=>[nose-.001,.551*(v-.5),mix(.745,bodyZ(nose,.551*(v-.5))-.012,u)]);
  // Annulus → rectangular rear wall, leaving the mouth open to the stop.
  const radius=.109,n=b.lite?40:80;
  b.grid(g,'rimDark',4,n,(u,v)=>{
    const t=TAU*v-PI*.25,co=cos(t),si=sin(t);
    const a=Math.max(Math.abs(co),Math.abs(si));
    const y=.277*co/a;
    const z=si>0?bodyZ(aft,y)-.005:floor-.009;
    return [aft,mix(radius*co,y,u),mix(Z+radius*si,Z+Math.abs(si)/a*(z-Z),u)];
  },true);
  const bore=group(g,'Receptacle',aft,0,Z);
  b.lathe(bore,'keeper',[[-.006,.104],[-.003,.115],[.004,.115],[.008,.104],[.033,.095]],n);
  b.lathe(bore,'steel',[[-.004,.104],[-.003,.101],[.024,.082],[.075,.081],[.079,.106],[.004,.11]],n);
  b.lathe(bore,'joint',[[.021,.084],[.053,.077],[.078,.079],[.104,.076],[.108,.02]],n);
  b.lathe(bore,'blued',[[.076,.063],[.061,.058],[.053,.055],[.052,.049],[.059,.043],[.083,.042]],n);
  b.lathe(bore,'haze',[[.052,.052],[.049,.049],[.05,.047],[.053,.044]],n);
  b.lathe(bore,'dark',[[.079,.042],[.075,.026],[.061,.023],[.06,.017],[.052,.011],[.052,.0001]],n);
  if(b.flight)return;
  b.rim(bore,'steel',.085,.079,.024,.022,64);
  b.rim(bore,'mag',.073,.11,.024,.044,52);
  b.rod(bore,'forged',[.116,0,0],[.128,0,0],.108,.092,48);
  b.rim(bore,'steel',.016,.113,.016,.008,56);
  circular(16,a=>{
    const at=(x,r)=>[x,r*cos(a),r*sin(a)];
    flushHead(b,bore,at(-.005,.109),[-1,0,0],.0031,a*7.3,'mag');
    b.rod(bore,'keeper',at(.068,.071),at(.089,.073),.0046,.0048,8);
    b.bolt(bore,at(.117,.099),[1,0,0],.0053);
  },.5);
  // A continuous elbow terminates at the existing forward manifold.
  const lead=[[12.116,0,.901],[12.116,0,.826],[12.092,0,.753],[12.032,0,.716],
    [11.836,0,.703],[11.657,0,.704],[11.521,0,.704]];
  const pipe=b.wire(g,'alu',lead,.044,22,42);
  for(const u of [.09,.377,.784,.951])b.clamp(g,pipe,u,.044,.014,'steel');
  b.rod(g,'steel',[11.521,-.061,.704],[11.521,.061,.704],.047,.047,28);
  for(const s of sides)b.bolt(g,[11.52,.022*s,.66],[0,0,-1],.009);
}

