import {T} from './shape.js';

// A single tile for the airframe. R is oxide bloom, G is the drag of
// deposits along flow, B is the stippled coating, A is local abrasion.
// All four channels are linear data. They filter to neutral in the distance.
export function patina(lite=false){
  const work=weather(lite);
  for(;;){const {done,value}=work.next();if(done)return value}
}
// In steps, for a page that is running.
export function* weather(lite=false){
  const n=lite?256:512,mask=n-1,bytes=new Uint8Array(n*n*4);
  let seed=61972;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
  const buf=new Float32Array(n*n),f=new Float32Array(n),gx=new Uint16Array(n);
  const smooth=q=>q*q*q*(10+q*(6*q-15));
  function field(nx,ny,k){
    const xmask=nx-1,ymask=ny-1,src=new Float32Array(nx*ny);
    for(let i=0;i<src.length;i++)src[i]=(random()-.5)*k;
    for(let x=0;x<n;x++){
      const a=x*nx/n;gx[x]=Math.floor(a);f[x]=smooth(a-gx[x]);
    }
    for(let y=0,p=0;y<n;y++){
      const b=y*ny/n,i=Math.floor(b),t=smooth(b-i),row=i*nx,next=((i+1)&ymask)*nx;
      for(let x=0;x<n;x++,p++){
        const j=gx[x],l=(j+1)&xmask;
        const a=src[row+j]+f[x]*(src[row+l]-src[row+j]);
        const c=src[next+j]+f[x]*(src[next+l]-src[next+j]);
        buf[p]+=a+t*(c-a);
      }
    }
  }
  function pack(channel){
    for(let i=0;i<buf.length;i++)bytes[i*4+channel]=Math.max(0,Math.min(255,128+buf[i]));
    buf.fill(0);
  }
  for(let i=4,k=127;i<=n;i*=2,k*=.742){field(i,i,k);yield}
  pack(0);yield;
  for(let i=8,k=99;i<=n;i*=2,k*=.881){field(Math.max(2,i/8),i,k);yield}
  pack(1);yield;
  field(64,64,81);yield;field(128,128,77);yield;
  for(let i=0;i<buf.length;i++)buf[i]+=134*(random()-.5);
  pack(2);yield;

  // Pairs of worn / unworn lips, curved cleaning marks and dragged grit.
  // Wrap each sample, including both sides of the seam.
  const dab=(x,y,v)=>{
    const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;
    buf[(i&mask)+n*(j&mask)]+=v*(1-a)*(1-b);
    buf[((i+1)&mask)+n*(j&mask)]+=v*a*(1-b);
    buf[(i&mask)+n*((j+1)&mask)]+=v*(1-a)*b;
    buf[((i+1)&mask)+n*((j+1)&mask)]+=v*a*b;
  };
  for(let i=0;i<n*.43;i++){
    const x=random()*n,y=random()*n,angle=random()*Math.PI*2;
    const a=Math.cos(angle),b=Math.sin(angle),r=(random()-.5)*.014;
    const strokes=1+Math.floor(9*random()**4),extent=7+random()**2*74;
    for(let j=0;j<strokes;j++){
      const reach=extent*(.38+random()*.62),shift=j*(.7+random()*1.5),power=(41+random()*112)/Math.sqrt(strokes);
      for(let t=0;t<reach;t++){
        const d=t*(reach-t)*r+shift,X=x+a*t-b*d,Y=y+b*t+a*d;
        const k=power*(.45+random()*.55)*Math.sin(Math.PI*t/reach);
        dab(X,Y,k);dab(X+b,Y-a,-.41*k);
      }
    }
  }
  pack(3);
  const tex=new T.DataTexture(bytes,n,n,T.RGBAFormat);
  tex.name='SR-71 / coating and wear';
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
  tex.anisotropy=lite?1:2;tex.needsUpdate=true;
  return tex;
}
