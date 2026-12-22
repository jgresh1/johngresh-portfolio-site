import {vec,mix,bodyZ,sample,sides,step} from './shape.js';
import {flushHead} from './retainers.js';

// A straight line between the three bearing blocks clears the slightly
// crowned deck. Each pin sits on the same sloping axis as its two leaves.
export function brakeDoors(b,shell){
  const start=28.812,end=29.786,w=.412;
  const z0=bodyZ(start,w),z1=bodyZ(end,w);
  const axis=vec(end-start,0,z1-z0).normalize();
  const hinges=[.122,.5,.878];
  const doors=sides.map(s=>{
    const fixed=shell(s);
    const rail=u=>[mix(start,end,u),w*s,mix(z0,z1,u)+.0104];
    const point=(u,v,d=0)=>{
      const x=mix(start+.0026,end-.0026,u),y=s*mix(.0018,.4098,v);
      return [x,y,bodyZ(x,y)+d];
    };
    const normal=(u,v)=>{
      const [x,y]=point(u,v),e=.0009;
      return vec(bodyZ(x-e,y)-bodyZ(x+e,y),bodyZ(x,y-e)-bodyZ(x,y+e),2*e).normalize().toArray();
    };
    return b.pivot(fixed,'Brake chute door',rail(.5),g=>{
      const nx=b.flight?9:b.lite?12:18,ny=b.flight?10:b.lite?14:24;
      b.grid(g,'hood',nx,ny,(u,v)=>point(u,v));
      b.grid(g,'grey',nx,ny,(u,v)=>point(u,v,-.014));
      // Continuous folded returns, recessed gasket and rubbed paint at
      // every moving edge, including the long centre seam.
      for(const i of [0,1])for(const side of [false,true]){
        const rim=(t,d)=>side?point(t,i,d):point(i,t,d),n=side?nx:ny;
        b.grid(g,'plateLip',n,1,(u,v)=>rim(u,-v*.014));
        b.wire(g,'joint',sample(n,t=>rim(t,-.002)),i&&side?.004:.0032,6,n);
        if(b.flight)continue;
        b.wire(g,'mag',sample(n,t=>rim(t,-.014)),.0024,5,n);
        if(b.micro){
          const count=side?12:6;
          for(let j=0;j<count;j++){
            const t=(j+.5)/count,k=i?.961:.039;
            const [u,v]=side?[t,k]:[i?.982:.018,t];
            if(side&&i&&hinges.some(m=>Math.abs(t-m)<.052))continue;
            flushHead(b,g,point(u,v,.00025),normal(u,v),.0041,5.22*t+3.71*j,'plateLip');
          }
        }
      }
      // Lap the gap under the moving leaf against a narrow fixed ledge.
      b.grid(fixed,'joint',nx,1,(u,v)=>{
        const x=mix(start,end,u),y=s*(.412-.016*v);
        return [x,y,bodyZ(x,.412)-.018*v];
      });
      b.grid(fixed,'joint',nx,1,(u,v)=>{
        const x=mix(start,end,u);return [x,s*mix(.412,.42,v),bodyZ(x,.412)-.044*v];
      });
      for(const u of [0,1])b.grid(fixed,'joint',ny,1,(i,j)=>{
        const x=mix(start,end,u),y=s*i*.413;
        return [x+(2*u-1)*.005*j,y,bodyZ(x,y)-.046*j];
      });
      // A flexible hinge seal rolls under the barrels. Back the long
      // joint so it stays dark even when viewed just below an open door.
      b.grid(fixed,'seal',nx,8,(u,v)=>{
        const [x,y,z]=rail(u),angle=v*3.142;
        return [x,y+s*.0081*Math.cos(angle),z-.004-.011*Math.sin(angle)];
      });
      b.grid(fixed,'joint',nx,1,(u,v)=>{
        const [x,y,z]=rail(u);return [x,y,mix(z-.004,bodyZ(x,.412)-.018,v)];
      });
      if(b.flight)return;
      for(const u of hinges){
        const pin=(a,d=0)=>{const [x,y,z]=rail(u+a);return [x,y,z+d]};
        b.rod(fixed,'steel',pin(-.053),pin(.053),.0052,.0052,12);
        // Interleaved hinge knuckles with thrust washers.
        for(const t of sides){
          b.rod(fixed,'plateLip',pin(t*.022),pin(t*.048),.0101,.0101,14);
          b.rod(fixed,'lockRing',pin(t*.048),pin(t*.051),.0078,.0078,12);
          b.rod(fixed,'keeper',pin(t*.02),pin(t*.022),.0095,.0095,12);
          const foot=(a,h)=>[a[0],s*(w+.031),bodyZ(a[0],w+.031)+h];
          for(const h of [-.004,.002]){
            b.grid(fixed,'plateLip',1,4,(i,j)=>{
              const a=pin(t*(.023+.023*i),h);
              return a.map((x,k)=>mix(x,foot(a,h)[k],j));
            });
          }
          const bolt=foot(pin(t*.035),.002);
          bolt[1]=s*(w+.022);bolt[2]=bodyZ(bolt[0],bolt[1])+.001;
          flushHead(b,fixed,bolt,normal(u,1),.0048,t*21*u);
        }
        b.rod(g,'plateLip',pin(-.0195),pin(.0195),.011,.011,16);
        b.grid(g,'plateLip',1,4,(i,j)=>{
          const v=u+(i-.5)*.038;
          const f=point(v,.91,j*.001),stem=rail(v);
          return f.map((x,k)=>mix(x,stem[k],j));
        });
        for(const t of sides)flushHead(b,g,point(u+t*.012,.938,.0015),normal(u,.938),.0042,22*u+t);
        // Pressed return channels, mounted on the inner sheet.
        for(const t of sides){
          b.grid(g,'mag',ny,1,(i,j)=>point(u+t*mix(.022,.012,j),mix(.023,.964,i),-.013-.014*j));
        }
        b.grid(g,'mag',ny,1,(i,j)=>point(u+.024*(j-.5),mix(.023,.964,i),-.027));
        if(b.micro)for(let j=0;j<6;j++){
          const v=(j+.5)/6;
          flushHead(b,g,point(u,v,-.027),normal(u,v).map(x=>-x),.0037,j*1.9,'steel');
        }
      }
      for(const u of [.29,.71]){
        const [x,y,z]=point(u,.036,-.027);
        b.cover(g,'plateLip',[x,y,z],[.056,.026,.029],.004);
        b.rod(g,'steel',[x-.031,y,z-.008],[x+.031,y,z-.008],.0062,.0062,12);
        for(const t of sides)flushHead(b,g,point(u+.017*t,.06),normal(u,.06),.0049,t*2.5+u);
      }
    });
  });
  return {doors,axis,update(p,v){
    const open=Math.max(step(0,.19,p.chute||0),v.hatchLift||0);
    for(let i=0;i<doors.length;i++)doors[i].quaternion.setFromAxisAngle(axis,-sides[i]*1.78*open);
  }};
}
