// Pulqui II. This is a play model. It uses the same circuit and switch layout
// as the inspection aircraft. Time always comes from the simulator clock.
const sat = x => Math.min(1, Math.max(0, x));
const follow = (a,b,k,dt) => a + (b-a) * (1-Math.exp(-k*dt));
const defaults = {
  battery:1, generator:1, pump:1, hyd:1, gyro:1, panel:1, nav:1, test:0,
  fuel:1, transfer:0, power:1, brake:0, landing:1, beacon:1, flood:0,
  sensors:1, tank:0, canopy:0, dimmer:.72, trim:0
};
export const START_ORDER = ['battery','generator','pump','hyd','gyro','sensors','fuel','power'];
export const AXES = ['portPedal','stbdPedal','column'];

export class PulquiSystems {
  constructor(f) {
    this.switches = {...defaults};
    this.reset(f);
  }

  reset(f, cold=false) {
    const c = this.switches;
    Object.assign(c,defaults);
    if(cold) {
      for(const key of Object.keys(c)) c[key]=0;
      c.dimmer=.72;
      f.spool=f.input.throttle=0;
    }
    f.fuelUsed=0;
    this.main=1050; this.reserve=460; this.charge=.82;
    this.volt=cold?0:27.8; this.amps=cold?0:3.78; this.pressure=cold?0:136;
    this.bus=this.generated=this.feed=this.burning=!cold;
    this.starter=this.transferring=false;
    this.brake=this.canopy=this.testLeft=0;
    this.core=this.gyro=this.authority=Number(!cold);
    this.rpm=cold?0:3500+8800*f.spool;
    this.egt=cold?18:358+320*f.spool;
    this.gyroBank=cold?1.137:f.bank; this.gyroPitch=cold?-.525:f.pitch;
    this.gyroHeading=f.heading;
    this.indicatedFuel=cold?0:this.main; this.indicatedTemp=cold?0:this.egt;
    this.guiding=cold;
  }

  nextSwitch() {
    return this.guiding ? START_ORDER.find(k=>!this.switches[k]) : null;
  }

  set(key,value,f) {
    if(!Object.hasOwn(this.switches,key)||!Number.isFinite(value)) return false;
    // Ground and canopy interlocks prevent a stray touch spoiling a flight.
    if (key==='canopy' && value && (!f.onGround || f.vel.length()>8)) return false;
    if (key==='test') this.testLeft=2;
    this.switches[key] = key==='dimmer' ? sat(value) :
      key==='trim' ? Math.max(-1,Math.min(1,value)) : +(value>0);
    return true;
  }

  step(h,f,moving) {
    const c=this.switches, i=f.input;
    this.testLeft=Math.max(0,this.testLeft-h); c.test=+(this.testLeft>0);
    this.generated=!!(c.generator && this.rpm>2500);
    const battery=!!(c.battery && this.charge>0);
    this.bus=this.generated||battery;
    const lamps=c.panel*(.97+c.dimmer*1.7)+c.nav*2.2+c.landing*8.8+c.flood*3+c.beacon*.8;
    let load=2.3+c.pump*4.4+c.hyd*5.1+c.gyro*2.8+c.sensors*1.6+c.transfer*3.1+c.test+lamps;
    this.transferring=!!(this.bus&&c.transfer&&this.reserve>0&&this.main<1200);
    if(this.transferring){
      const q=Math.min(this.reserve,1200-this.main,h*2.2);
      this.main+=q; this.reserve-=q;
    }
    this.feed=!!(this.bus&&c.pump&&c.fuel&&this.main>0);
    this.starter=!!(this.feed&&c.power&&this.rpm<1900);
    this.burning=!!(this.feed&&c.power&&this.rpm>=1050);
    if(this.starter) load+=43;
    this.amps=c.battery ? (this.generated ? Math.min(8,(1-this.charge)*21) : battery ? -load : 0) : 0;
    this.charge=sat(this.charge+h*this.amps/(3600*24));
    this.volt=this.generated ? 28.1-load*.009 : battery ? 22.1+this.charge*3.5-load*.04 : 0;

    // The starter spools the core before combustion can sustain it. Only
    // combustion commands thrust. At idle the motor keeps the bus alive.
    const target=this.burning ? 1 : this.starter ? .46 : 0;
    this.core=follow(this.core,target,this.burning ? 1.13 : this.starter ? .82 : .77,h);
    const requested=this.burning?i.throttle:0;
    f.spool=follow(f.spool,requested,1/(requested>f.spool?1.9:1.2),h);
    this.rpm=this.core*(3500+8800*f.spool);
    this.egt=follow(this.egt,18+(this.burning?(340+320*f.spool):0),this.burning?1.8:.2,h);
    if(this.burning){
      const burn=Math.min(this.main,(.075+.55*f.spool)*h);
      this.main-=burn; f.fuelUsed+=burn;
      if(this.guiding && !this.nextSwitch() && this.rpm>2600) this.guiding=false;
    }
    const demand=moving||Math.abs(this.brake-Math.max(c.brake,i.brake))>.005;
    this.pressure=follow(this.pressure,this.bus&&c.hyd?(demand?112:136):0,demand?3.9:1.8,h);
    this.authority=sat((this.pressure-34)/73);
    this.brake=follow(this.brake,Math.max(c.brake,i.brake),7.7*this.authority,h);
    if(!f.onGround||f.vel.length()>8) c.canopy=0;
    this.canopy=follow(this.canopy,c.canopy,2.6,h);
    this.gyro=follow(this.gyro,+(this.bus&&c.gyro),1.16,h);
    this.gyroBank=follow(this.gyroBank,f.bank*this.gyro+1.137*(1-this.gyro),3.7,h);
    this.gyroPitch=follow(this.gyroPitch,f.pitch*this.gyro-.525*(1-this.gyro),6,h);
    const d=((f.heading-this.gyroHeading+540)%360)-180;
    this.gyroHeading=(360+this.gyroHeading+d*sat(6*h*this.gyro))%360;
    const sensors=this.bus&&c.sensors;
    this.indicatedFuel=follow(this.indicatedFuel,sensors?(c.tank?this.reserve:this.main):0,3.7,h);
    this.indicatedTemp=follow(this.indicatedTemp,sensors?this.egt:0,4.1,h);
  }
}
