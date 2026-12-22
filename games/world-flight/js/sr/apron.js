import {T,CG,breadth,wingStart,span,forecast,aft,nacelle,unitEnd,rad} from './shape.js';

// Integrate the outline under a family of area lights. Channels are the
// responses to a small window, the skylights and the fill from the walls.
// Constructed on the first visit to the hangar, never on an animation frame.
export function overhead(){
  const w=288,h=192,source=new Float32Array(w*h);
  const a=new Float32Array(w*h),b=new Float32Array(w*h),rgba=new Uint8Array(w*h*4);
  for(let i=0;i<w;i++){
    const x=(i+.5)/6-7,r=breadth(x);
    for(let j=0;j<h;j++){
      const y=Math.abs((j+.5)/6-16);
      const shell=x>=1.02&&x<32.74&&y<=r;
      const wing=y>=wingStart&&y<=span&&x>forecast(y)&&x<aft(y);
      if(shell||wing)source[i+w*j]=1;
    }
  }
  // Include both bent nacelles, their projecting inlet cones and ejectors.
  for(let i=-30;i<=unitEnd*20;i++){
    const t=i/20,[x,y]=nacelle(1,t),r=t<0?.37*(t+1.5):rad(t);
    const col=Math.floor((x+7)*6);
    for(let j=0;j<h;j++)if(Math.abs(Math.abs((j+.5)/6-16)-y)<r)source[col+w*j]=1;
  }
  // Three separable sliding box filters approximate each normal lobe.
  // Border samples are outside the aircraft, so the falloff is continuous.
  function pass(input,out,cols,rows,step,stride,r){
    const weight=1/(1+2*r);
    for(let i=0;i<rows;i++){
      const start=i*stride;
      let sum=0;
      for(let j=0;j<r;j++)sum+=input[start+j*step];
      for(let j=0;j<cols;j++){
        if(j+r<cols)sum+=input[start+(j+r)*step];
        if(j>r)sum-=input[start+(j-r-1)*step];
        out[start+j*step]=sum*weight;
      }
    }
  }
  for(const [channel,r] of [3,7,16].entries()){
    a.set(source);
    for(let n=0;n<3;n++){
      pass(a,b,w,h,1,w,r);pass(b,a,h,w,w,1,r);
    }
    for(let i=0;i<w*h;i++)rgba[4*i+channel]=Math.round(255*a[i]);
  }
  const map=new T.DataTexture(rgba,w,h);
  map.name='Blackbird • floor coverage';map.magFilter=map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

// The game uses y-up and places the mesh relative to the centre of mass.
// Map the same plan projection onto its travelling ground shadow. It moves
// with the landing gear and fades as sunlight comes through the door.
export const shadowOffset=17-CG[0];
export function blackbirdShadow(master){
  const geometry=new T.PlaneGeometry(32,48).rotateX(-Math.PI/2);
  const uv=geometry.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,1-uv.getY(i),uv.getX(i));
  const map=overhead(),rgba=map.image.data;
  for(let i=0;i<rgba.length;i+=4){
    rgba[i+3]=Math.round(.193*rgba[i]+.527*rgba[i+1]+.265*rgba[i+2]);
    rgba[i]=rgba[i+1]=rgba[i+2]=255;
  }
  const material=new T.MeshBasicMaterial({map,color:0x09121d,transparent:true,toneMapped:false,depthWrite:false});
  const sheet=new T.Mesh(geometry,material);
  sheet.name='SR-71A • floor coverage';
  sheet.onBeforeRender=()=>material.opacity=master.material.opacity;
  return sheet;
}
