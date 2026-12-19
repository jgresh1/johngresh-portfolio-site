// Low-speed air data. Two separate pneumatic lines, calibrated against
// sea-level reference density. Pressure is in pascals, angles in radians,
// distance in metres. Line time constants and the bench inputs are estimates.
const reference=101325,rho=1.225,T0=288.15,L=.0065,H=T0/L,exponent=5.25588;
const tropopause=11000,boundary=reference*(1-tropopause/H)**exponent;
const lag=(from,to,k)=>from+(to-from)*k;
const limit=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));

export function pressureAt(alt){
  return alt<tropopause?reference*(1-alt/H)**exponent:boundary*Math.exp((tropopause-alt)/6341.62);
}
export function heightAt(pressure){
  return pressure>=boundary?H*(1-(pressure/reference)**(1/exponent)):
    tropopause+6341.62*Math.log(boundary/pressure);
}

export class AirData {
  constructor(){
    this.ram=this.static=reference;
    this.speed=this.alt=this.vs=this.heading=this.alpha=this.beta=this.change=0;
    this.g=1;this.turn=0;this.lastHeading=0;
    this.sealRam=this.sealStatic=this.sampled=false;
    this.resetBench();
  }
  resetBench(){
    // Test pressure never drives the actual flight forces or the jet.
    this.test={speed:0,alt:0,vs:0,heading:0,g:1,alpha:0,beta:0,turn:0};
    this.sealRam=this.sealStatic=false;
  }
  update(h,air){
    const q=air.ground==null?this.test:air;
    const altitude=limit(q.alt,-720,30000);
    const ps=pressureAt(altitude),density=rho*(ps/reference)*T0/(T0-L*Math.min(tropopause,altitude));
    const pt=ps+.5*density*q.speed*q.speed;
    const k=this.sampled?1-Math.exp(-h/.112):1;
    const s0=this.static,t0=this.ram;
    if(!this.sealRam)this.ram=lag(t0,pt,k);
    if(!this.sealStatic)this.static=lag(s0,ps,k);
    this.change=Math.max(Math.abs(this.static-s0),Math.abs(this.ram-t0));
    this.speed=Math.sqrt(2*Math.max(0,this.ram-this.static)/rho);
    this.alt=heightAt(this.static);
    // The instantaneous climb input is damped by the instrument's bleed.
    // The bench supplies climb rate separately from its altitude setting.
    const rate=this.sealStatic?0:q.vs;
    this.vs=lag(this.vs,rate,this.sampled?1-Math.exp(-h/.85):1);
    const turn=(q.heading-this.heading)*Math.PI/180;
    const change=(q.heading-this.lastHeading)*Math.PI/180;
    const rateDeg=q===this.test?q.turn:this.sampled?Math.atan2(Math.sin(change),Math.cos(change))*180/Math.PI/h:0;
    this.turn=lag(this.turn,limit(rateDeg,-12,12),1-Math.exp(-h/.36));
    this.lastHeading=q.heading;
    this.heading=(360+this.heading+Math.atan2(Math.sin(turn),Math.cos(turn))*180/Math.PI*k)%360;
    this.alpha=lag(this.alpha,limit(q.alpha,-.54,.54),k);
    this.beta=lag(this.beta,limit(q.beta,-.54,.54),k);
    this.g=lag(this.g,q.g,k);
    this.sampled=true;
  }
  get moving(){
    return this.change>.001||Math.abs(this.vs-(this.sealStatic?0:this.test.vs))>.002||Math.abs(this.turn-this.test.turn)>.003||
      Math.abs(this.alpha-this.test.alpha)+Math.abs(this.beta-this.test.beta)>.0001||
      Math.abs(this.g-this.test.g)>.0005||Math.abs(Math.sin((this.heading-this.test.heading)*Math.PI/360))>.0001;
  }
}
