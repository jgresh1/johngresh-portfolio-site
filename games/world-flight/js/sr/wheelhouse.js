import {T,TAU,PI,cos,sin,mix,sides,sample,WELLS} from './shape.js';

// The tyre pack sweeps IN under this shell. The skirt ends above the
// axle line. The lower side must stay open over the entire wheel path.
export const shield={radius:.443,crown:.023,half:.423,center:.533};
function heatShield(b,g,x,s){
  const {radius:r,crown:z0,half:h,center}=shield;
  // The axle turns with the leg. Three wheels stack vertically in
  // this position, so the upper corners need a broad radius.
  const pt=(q,t,d=0)=>{
    const w=r/(cos(q)**6+sin(q)**6)**(1/6)+d;
    return [x+w*cos(q),s*(center+t),z0+w*sin(q)];
  };
  const inward=q=>{
    const a=cos(q)**5,c=sin(q)**5;
    return [-a,0,-c];
  };
  const n=b.micro?48:27,a=.037;
  const hoop=(u,t,d=0)=>pt(mix(a,PI-a,u),t,d);
  const strip=(m,l,k,d,t=d)=>b.grid(g,m,n,1,(u,v)=>hoop(u,mix(l,k,v),mix(d,t,v)));
  strip('shield',-h,h,0);
  strip('oxide',-h,h,.009);
  for(const k of sides){
    strip('keeper',k*h,k*h,0,.009);
    strip('joint',(h-.039)*k,h*k,-.001);
    strip('mag',(h-.035)*k,(h-.01)*k,-.004);
    strip('keeper',(h-.035)*k,(h-.035)*k,-.004,.003);
    strip('forged',(h-.009)*k,h*k,-.004,.006);
    const t=k<0?0:1;
    b.join(g,'mag',hoop(t,-h,.004),hoop(t,h,.004),.024,.017);
    // Two deep saddles tie each side back into the roof and end wall.
    for(const v of [-.251,.23]){
      const Y=s*(center+v);
      b.join(g,'forged',[x+.447*k,Y,.173],[x+.605*k,Y,.211],.047,.036);
      b.join(g,'mag',[x+.318*k,Y,.47],[x+.319*k,Y,.563],.043,.061);
      b.box(g,'mag',[x+.312*k,Y,.475],[.042,.071,.012]);
      b.join(g,'steel',[x+.286*k,Y,.515],[x+.351*k,Y,.515],.088,.022);
      b.join(g,'mag',[x+.454*k,Y,.269],[x+.59*k,Y,.195],.039,.032);
      b.box(g,'mag',[x+.587*k,Y,.21],[.036,.117,.15]);
      b.box(g,'forged',[x+.318*k,Y,.547],[.134,.097,.032]);
    }
    if(b.micro)for(let i=0;i<24;i++){
      const q=(i+.5)*PI/24;
      b.bolt(g,pt(q,(h-.022)*k,-.004),inward(q),.0059,'steel');
    }
  }
  for(const y of [-.141,.141]){
    strip('sooted',y-.015,y+.015,-.0008);
    strip('rimDark',y-.01,y+.01,-.0026);
    if(b.micro)for(let i=0;i<14;i++){
      const q=(i+.48)*PI/14;
      b.bolt(g,pt(q,y,-.0025),inward(q),.0041,'steel');
    }
  }
  if(b.micro)for(const t of [.159,.504,.836]){
    const d=t>.51?.009:.008;
    b.grid(g,'sooted',2,1,(u,v)=>hoop(t+(u-.5)*d,mix(-h,h,v),-.0013));
    b.grid(g,'oxide',2,1,(u,v)=>hoop(t+(u-.5)*.006,mix(-h,h,v),-.002));
  }
}

// Rolled stiffeners and the hydraulic supply. Hardware stays with the
// end webs. Every pipe starts at a bulkhead union and ends at a fitting.
function mainPipes(b,g,x,s){
  const [a,c]=WELLS.main;
  for(const k of sides){
    const wall=k<0?a:c;
    const at=(t,y,z)=>[wall-k*t,s*y,z];
    const axis=[-k,0,0];
    // Channel above the inner door.
    b.join(g,'forged',at(.015,.117,-.124),at(.015,1.715,-.086),.036,.057);
    b.join(g,'steel',at(.036,.117,-.131),at(.036,1.715,-.093),.009,.015);
    if(b.micro)for(let j=0;j<11;j++){
      const f=(j+.5)/11;
      b.bolt(g,at(.034,.117+1.598*f,-.111+.038*f),axis,.0068,'mag');
    }
    b.cover(g,'mag',at(.058,1.089,.136),[.071,.146,.199],.013);
    b.rod(g,'forged',at(0,.279,-.245),at(.072,.279,-.245),.041,.038,12);
    for(const i of b.lite?[0,2]:[0,1,2]){
      const z=-.213-.029*i;
      const y=.215+i*.073;
      const e=1.04+.048*i;
      b.cover(g,'forged',at(.018,y,z-.019),[.037,.059,.064],.007);
      b.loom(g,['mag','alu','bronze'][i],[
        at(.029,y,z),at(.055,y,z),at(.067,y+.029,z),at(.067,.651,z+.021),
        at(.067,.781,z+.036),at(.067,e-.06,-.154-.022*i),
        at(.067,e,-.114-.018*i),at(.067,e,.058)
      ],.0077,2,'steel');
      if(b.micro){
        b.rod(g,'keeper',at(.067,e,.032),at(.067,e,.057),.014,.014,6);
        b.rod(g,'steel',at(.067,e,.039),at(.067,e,.046),.015,.015,9);
      }
    }
    for(const y of [.481,.782]){
      b.box(g,'joint',at(.046,y,-.222+(y<.516?0:.026)),[.029,.021,.108]);
      b.box(g,'mag',at(.081,y,-.222+(y<.516?0:.026)),[.012,.021,.108]);
      b.bolt(g,at(.088,y,-.184+(y<.516?0:.026)),axis,.0059);
    }
    for(const d of sides){
      const zz=.14+.036*d;
      b.rod(g,'keeper',at(.039,1.138,zz),at(.08,1.184,zz),.016,.016,6);
      // The outer runs turn up onto the wing spar, clear of the leg.
      const y=1.334+.071*d;
      b.loom(g,d<0?'alu':'nickel',[at(.072,1.17,zz),at(.084,1.213,zz),
        at(.087,y-.058,zz),at(.07,y+.05,.098+d*.021),at(.053,1.738,.059+.018*d),
        at(.053,2.004,.06+.018*d),at(.053,2.114,.059+.019*d),at(.03,2.153,.059+.019*d)],.0069,4,'keeper');
      b.box(g,'iron',at(.022,2.163,.063),[.042,.063,.094]);
    }
  }
  // Paired feeds to opposite sides of the fixed trunnion of the jack.
  for(const k of sides){
    const z=.148+.04*k;
    const at=(X,y,h)=>[X,s*y,h];
    b.loom(g,k>0?'alu':'blued',[
      at(c-.083,1.064,z),at(c-.126,1.064,z),at(c-.188,1.046,z+.037),
      at(x+.34,1.046,z+.045),at(x+.256,1.061,z+.043),
      at(x+.24,1.11,z+.041)],.0083,3,'keeper');
  }
}


// In the nose bay the tank channels are separate from the insulated
// forward pocket. The round air inlet and the sockets face the ramp.
function groundServices(b,g){
  const [,,w]=WELLS.nose;
  for(const s of sides){
    const at=(x,h,d)=>[x,s*(w-d),h];
    // Stitched insulation, with the backing still visible at each seam.
    for(const [x,d]of [[8.126,.477],[8.614,.508],[9.133,.511],[9.655,.507],[10.172,.542]]){
      const hi=x<9?.511:.143;
      const p=(u,v,t=0)=>{
        const h=Math.max(0,sin(PI*u)*sin(PI*v));
        const wrinkle=sin(21*u+v*6.4+x)*cos(16*v-u*5)+.42*sin(41*u+sin(v*17));
        return at(x+u*d,mix(-.479,hi,v),.004+t+Math.sqrt(h)*(.012+.0036*wrinkle));
      };
      b.grid(g,'insulator',b.micro?19:6,b.micro?26:8,(u,v)=>p(u,v));
      for(const u of [0,1]){
        b.wire(g,'cover',sample(4,v=>p(u,v)),.0038,6);
        if(b.micro)for(const v of [.018,.509,.98])b.bolt(g,p(u,v),[0,-s,0],.008,'keeper');
      }
      for(const v of [0,1])b.wire(g,'gasket',sample(4,u=>p(u,v)),.0056,7);
      if(b.micro){
        for(const t of [.061,.932]){
          b.grid(g,'insulatorSeam',1,24,(u,v)=>p(t+u*.021,v,.0015));
        }
        b.grid(g,'insulatorSeam',18,1,(u,v)=>p(u,.532+v*.021,.0018));
      }
    }
    // The leads turn back into their receptacles at both ends.
    for(const i of [0,1]){
      const h=-.253-.039*i,y=.058+.025*i;
      b.loom(g,i?'steel':'cord',[at(8.123,h,y),at(8.235,h,y),at(8.319,h,y),
        at(8.792,h+.034,y),at(9.727,h+.031,y),at(9.91,h+.042,y),
        at(10.136,h+.14,y),at(10.283,h+.154,y),at(10.387,h+.154,y)],.0085,5,'mag');
      b.box(g,'mag',at(10.413,h+.154,y),[.088,.1,.036]);
    }
    for(const x of [8.477,8.824,9.391,9.849]){
      b.box(g,'mag',at(x,x<8.6?-.266:-.242,.042),[.032,.077,.086]);
      b.box(g,'keeper',at(x,x<8.6?-.266:-.242,.097),[.031,.01,.079]);
    }
    b.cover(g,'forged',at(8.143,-.264,.087),[.054,.132,.133],.01);
  }
  // Ground conditioning port with a perforated inner screen.
  const x=8.468;
  const z=(m,a,h,r,R=r,n=42)=>b.rod(g,m,[x,0,a],[x,0,h],r,R,n);
  z('mag',.529,.513,.172);
  z('keeper',.514,.506,.151);
  z('dark',.507,.487,.13,.127);
  z('joint',.488,.486,.102);
  for(const [r,h,m]of [[.137,.502,'steel'],[.122,.489,'mag'],[.106,.486,'keeper']]){
    b.add(g,m,new T.TorusGeometry(r,.005,7,b.lite?28:44).translate(x,0,h));
  }
  if(b.micro){
    for(let i=0;i<12;i++){
      b.bolt(g,[x+.161*cos(i*TAU/12),.161*sin(i*TAU/12),.512],[0,0,-1],.006);
    }
    for(let j=-8;j<=8;j++){
      const u=.012*j,t=Math.sqrt(.107**2-u*u);
      b.rod(g,'mag',[x+u,-t,.485],[x+u,t,.485],.0019,.0019,5);
      b.rod(g,'forged',[x-t,u,.484],[x+t,u,.484],.0017,.0017,5);
    }
  }
  b.cover(g,'forged',[8.962,0,.479],[.243,.461,.098],.018);
  b.cover(g,'joint',[8.962,0,.429],[.219,.432,.011],.004);
  for(const s of sides)for(const k of sides)b.bolt(g,[8.962+.097*s,.203*k,.423],[0,0,-1],.006);
  for(const [y,r,count]of [[-.114,.068,3],[.044,.043,6],[.142,.032,3]]){
    const facing=(m,h,l,u,n=19)=>b.rod(g,m,[8.962,y,h],[8.962,y,l],r*u,r*u,n);
    facing('mag',.424,.412,1.05,8);facing('keeper',.412,.397,.866);
    facing('blackPaint',.397,.396,.751);
    for(let i=0;i<count;i++){
      const a=TAU*i/count;
      const p=[8.962+.432*r*cos(a),y+.432*r*sin(a)];
      b.rod(g,'gasket',[...p,.397],[...p,.392],.201*r,.174*r,10);
      b.rod(g,'brass',[...p,.393],[...p,.387],.094*r,.094*r,8);
    }
  }
}

export function equipWell(b,bay,s,x){
  if(!s)return groundServices(b,bay);
  heatShield(b,bay,x,s);
  mainPipes(b,bay,x,s);
}

