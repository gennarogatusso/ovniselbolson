export const W = 960, H = 540, GROUND = 450, WORLD = 3200;
export const DIFFICULTY = { movement: 1.20, frequency: 1.20, aggression: 1.20 } as const;
export const SPECIAL_ATTACK_ANIM_DURATION = 1.2;
export const SPECIAL_ATTACK_RELEASE_DELAY = 0.8;
export const SPECIAL_PROJECTILE_SPEED = 300;
export const SPECIAL_ATTACK_DAMAGE_FACTOR = 0.5;
export const SPECIAL_ATTACK_UFO_DAMAGE = 35 * SPECIAL_ATTACK_DAMAGE_FACTOR;
export const SPECIAL_ATTACK_SHIP_DAMAGE = 32 * SPECIAL_ATTACK_DAMAGE_FACTOR;
export const COMBAT_TIP_SLIDE_DURATION = 1;
export const COMBAT_TIP_HOLD_DURATION = 3.4;
export const COMBAT_TIP_CARD_DURATION = COMBAT_TIP_SLIDE_DURATION * 2 + COMBAT_TIP_HOLD_DURATION;
export const COMBAT_TIP_SEQUENCE_DURATION = COMBAT_TIP_CARD_DURATION * 2;
export const CROSS_RISE_FRAME_COUNT = 6;
export const CROSS_RISE_DURATION = 2.4;
export const ALIEN_MESSAGE = "#%3# indescifrable.... GATO....#%3 ME PERTENECE ... #%indescifrable";
export const ALIEN_SPEECH_DURATION = 5;
export const ALIEN_ATTACK_DURATION = 2.5;
export const ENDINGS = {
  revenge: { title: "¡FELICIDADES! MATASTE AL OVNI PERO NO RECUPERASTE TU GATO", sub: "FINAL N.º 1 — BAD ENDING" },
  continuation: { title: "CONTINUARÁ", sub: "FINAL N.º 2 — ALGO SALIÓ DE LA NAVE" },
  abduction: { title: "CONTINUARÁ", sub: "UFOCAT — ABDUCCIÓN EN EL BOSQUE" },
  cross: { title: "CONTINUARÁ...", sub: "UFOCAT — CERRO DE LA CRUZ · EL BOLSÓN" },
} as const;
export type Ending = keyof typeof ENDINGS;
export type Screen = "title" | "play" | "paused" | "win" | "lose";
export const CINEMATIC = new Set(["help", "crash", "arrive", "reunion", "alien", "speech", "attack", "fade", "jets", "aftermath", "bedroom"]);
export function shotInterval(hp: number) { return (hp < 40 ? 0.9 : 1.4) / DIFFICULTY.frequency; }
export function projectileDamage(b: {kind?: string}) { return b.kind === "stone" ? 3 : 4; }
export type Shot = { x: number; y: number; vx: number; vy: number; life: number; delay?: number; kind?: "stone" | "special" | "rifle" | "rocket" | "ufoBurst" | "ufoOrbital" | "ufoHeavy"; specialTarget?: "ufo" | "shipEnemy" | "soldier" | "agent"; targetIndex?: number };
type Jet = { x: number; y: number; start: number; fired: [boolean, boolean] };
type JetShot = { x: number; y: number; vx: number; vy: number; life: number; target: "ufo" | "alien" };
type Ally = {x:number;y:number;hp:number;hurt:number;cd:number;walk:number;dead:boolean};
type UfoAttack = 'idle'|'aimed'|'burst'|'orbital'|'heavy';
type CombatFx = {x:number;y:number;life:number;c:string;vx?:number;vy?:number;size?:number;maxLife?:number;shape?:'spark'|'ring'|'dust';glow?:boolean};
export const SHIP = { floor: 452, left: 48, right: 910, boxX: 480, boxY: 185, boxHits: 4, reactorX: 847, reactorY: 282, chargeTime: 1.8, rollTime: .52, rollCooldown: 1.1 } as const;
export const SWORD_PRIMARY_DAMAGE = 35 * 1.3;
export const SWORD_PRIMARY_RANGE = 112 * 1.3;
export const SWORD_PRIMARY_FRAME_COUNT = 8;
export const SWORD_PRIMARY_FRAME_DURATION = .1425;
export const SWORD_PRIMARY_DURATION = SWORD_PRIMARY_FRAME_COUNT * SWORD_PRIMARY_FRAME_DURATION;
export const SWORD_PRIMARY_IMPACT_TIME = SWORD_PRIMARY_FRAME_DURATION * 3;
export const SWORD_PRIMARY_SOUND_TIME = SWORD_PRIMARY_IMPACT_TIME - .12;
export const AGENT_SHIELD_BLOCKS_TO_BREAK = 2;
export const AGENT_SHIELD_BREAK_DURATION = 2.1;
export const AGENT_ULTIMATE_FRAME_COUNT = 10;
export const AGENT_ULTIMATE_FRAME_DURATION = .2;
export const AGENT_ULTIMATE_SEQUENCE_DURATION = AGENT_ULTIMATE_FRAME_COUNT * AGENT_ULTIMATE_FRAME_DURATION;
export const AGENT_ULTIMATE_BLAST_DURATION = 4.25;
export const AGENT_WARNING_MESSAGE = 'Esta es un área restringida, un paso más y disparo';
export const AGENT_WARNING_DURATION = 4.8;
export const FOREST = { deer: 1820, ship: 3640, abduction: 3900, top: 410, bottom: 490, speed: 260 } as const;
export function forestIsFree(s:S){return s.phase==='bedroom'&&['forestRun','burned','ship'].includes(s.chapter.stage);}
export function computerAvailable(s:S){return roomIsFree(s)&&!s.chapter.night&&Math.hypot(s.chapter.roomX-350,s.chapter.roomY-418)<80;}
export function closeComputer(s:S){s.chapter.computer=false;s.keys={};s.fire=false;}
export type ShipStage = 'dormant'|'awakening'|'verdict'|'catEntry'|'eyeCharge'|'rescue'|'rise'|'labFree'|'door'|'combat'|'pickup'|'overload'|'emergency'|'impact'|'crossRise'|'crossFree'|'contemplate'|'crossSunset'|'crossWalkIntro'|'crossWalk'|'militaryIntro'|'soldierFight'|'soldierUltimateThrow'|'soldierUltimateAscend'|'soldierUltimateBeam'|'soldierEnd'|'soldierExit'|'agentEntrance'|'agentFight'|'agentUltimate'|'agentUltimateBlast'|'agentEnd'|'trailWalk'|'trailEnd'|'swordIntro'|'swordReady'|'swordPickup'|'swordEquipped'|'swordAttack'|'baseFade'|'baseApproach'|'baseEnd'|'end';
type ShipEnemy = {x:number;y:number;hp:number;kind:'direct'|'psychic';cd:number;windup:number;hurt:number;deadTime:number;face:number;knockbackX?:number;stagger?:number};
type GroundSoldier = {id:number;x:number;y:number;hp:number;maxHp:number;role:'bazooka'|'shield';cd:number;walk:number;hurt:number;deadTime:number;firePose?:number;state:'cover'|'advance'|'fire'|'hit'};
export type GroundAgent = {id:number;x:number;y:number;hp:number;maxHp:number;kind:'regular'|'shield';cd:number;walk:number;hurt:number;deadTime:number;firePose:number;face?:-1|1;state:'guard'|'advance'|'aim'|'hit';blockFlash?:number;shieldBlocks?:number;shieldBreak?:number;shieldDisabled?:boolean;knockbackX?:number;stagger?:number};
function newShip(){return {stage:'dormant' as ShipStage,time:0,x:480,y:SHIP.floor as number,vy:0,jumpHeld:false,catUltimateUsed:false,trailProgress:0,baseProgress:0,walk:0,face:1,hp:100,hurt:0,catX:70,catY:SHIP.floor as number,roll:0,rollCd:0,rollHeld:false,rollFace:1,push:'none' as 'none'|'lean'|'flight'|'wall'|'fall',pushTime:0,pushVx:0,pushVy:0,pushFrom:0,specialCd:0,specialAnim:0,aimX:SHIP.boxX as number,aimY:SHIP.boxY as number,aimActive:false,boxHp:SHIP.boxHits as number,boxBroken:false,weaponY:SHIP.boxY as number,weaponVy:0,armed:false,charge:0,beam:0,beamX:0,beamY:0,beamTx:0,beamTy:0,beamCd:0,fireCd:0,flash:0,shake:0,reactorHp:100,reactorHit:0,eHeld:false,shots:[] as Shot[],bolts:[] as Shot[],enemies:[] as ShipEnemy[],soldiers:[] as GroundSoldier[],agents:[] as GroundAgent[],agentCombatActive:false,agentMana:0,agentKills:0,agentBurned:false,agentBurnedTime:0,agentWarning:0,sounds:[] as string[],labDead:0,swordAttackHeld:false,swordSwingRemaining:0,swordSwingHitApplied:false,swordSwingSoundPlayed:false,swordSwingFace:1};}
export function newState() {
  return {
                t: 0, phase: "walk" as "awka" | "walk" | "descend" | "beam" | "rise" | "noo" | "draw" | "fight" | "boom" | "over" | "help" | "crash" | "arrive" | "reunion" | "alien" | "speech" | "attack" | "fade" | "jets" | "aftermath" | "bedroom" | "spaceship",
    ship: newShip(),
      chapter: { enabled: false, computer: false, stage: 'truck' as 'truck' | 'unload' | 'trump' | 'approach' | 'milei' | 'leave' | 'roomFade' | 'feed' | 'meal' | 'sleepChoice' | 'toBed' | 'settle' | 'quiet' | 'light' | 'wakeChoice' | 'waking' | 'missing' | 'search' | 'exit' | 'forestFade' | 'forestRun' | 'deer' | 'burned' | 'ship' | 'beam' | 'lift' | 'vanished' | 'complete', time: 0, truckX: 0, roomX: 115, roomY: 435, roomWalk: 0, roomDirection: 'right' as 'right'|'left'|'up'|'down', moving: false, night: false, fed: false, searching: false, forestX: 0, forestY: GROUND, forestRunTime: 0, forestFace: 1, forestHasMoved: false, catGone: false, eHeld: false },
     intro: { stage: 'opening' as 'opening' | 'beer' | 'drinking' | 'approach' | 'offer' | 'smoking' | 'warning' | 'rising' | 'leave' | 'depart' | 'done', time: 0, drinks: 0, npcX: -285, eHeld: false },
    pt: 0, combatTipsTime: -1, cam: 0,
    p: { x: 200, y: GROUND, vy: 0, face: 1, hp: 100, hurt: 0, crouch: false, armed: 0, flash: 0, walk: 0, roll: 0, rollCd: 0, rollHeld: false, rollFace: 1 },
    cat: { x: 150, y: GROUND, gone: false, walk: 0 },
    u: { x: 600, y: -80, hp: 100, hit: 0, recoil: 0, tx: 600, cd: 2, moveCd: 1.1, dash: 0, dashDir: 1, vis: false, attack: 'idle' as UfoAttack, windup: 0, windupDuration: 0, attackX: 600, attackY: GROUND-30, patternIndex: 0, phase: 1 },
    shots: [] as Shot[], lasers: [] as Shot[], fx: [] as CombatFx[],
    allies: [{ x: 430, y: GROUND, hp: 100, hurt: 0, cd: 0.3, walk: 0, dead: false }, { x: 490, y: GROUND, hp: 100, hurt: 0, cd: 0.8, walk: 0, dead: false }] as [Ally, Ally],
        recruited: false, pendingHelp: false, crashX: 2820, crashStart: { x: 0, y: 0 }, jets: [{ x: 0, y: 125, start: 0.2, fired: [false, false] }, { x: 0, y: 185, start: 0.5, fired: [false, false] }] as Jet[], jetShots: [] as JetShot[], alien: { x: 2840, y: GROUND, reveal: 0, stand: 0, riseFrame: 0 }, alienHit: false, ufoHits: 0,
    msg: "", msgT: 0, specialCd:0, specialAnim:0, keys: {} as { l?: boolean; r?: boolean; j?: boolean; c?: boolean; e?: boolean; [k: string]: boolean | undefined }, fire: false, fireCd: 0,
  };
}
export type S = ReturnType<typeof newState>;

export function triggerSpecial(s:S):boolean{
 if(s.phase==='fight'){
  if(s.specialCd>0||s.u.hp<=0||!s.u.vis)return false;
  const p=s.p;s.shots.push({x:p.x+p.face*28,y:p.y-50,vx:p.face*SPECIAL_PROJECTILE_SPEED,vy:0,life:3,delay:SPECIAL_ATTACK_RELEASE_DELAY,kind:'special',specialTarget:'ufo'});
  s.specialCd=5;s.specialAnim=SPECIAL_ATTACK_ANIM_DURATION;return true;
 }
 if(s.phase==='spaceship'&&s.ship.stage==='combat'){
  const a=s.ship;if(a.specialCd>0)return false;
  let index=-1,best=Infinity;
  a.enemies.forEach((e,i)=>{if(e.hp<=0)return;const d=Math.hypot(e.x-a.x,(e.y-48)-(a.y-58));if(d<best){best=d;index=i;}});
  if(index<0)return false;
  a.shots.push({x:a.x+a.face*34,y:a.y-66,vx:a.face*SPECIAL_PROJECTILE_SPEED,vy:0,life:3,delay:SPECIAL_ATTACK_RELEASE_DELAY,kind:'special',specialTarget:'shipEnemy',targetIndex:index});
  a.specialCd=5;a.specialAnim=SPECIAL_ATTACK_ANIM_DURATION;shipSound(s,'super');return true;
 }
 if(s.phase==='spaceship'&&s.ship.stage==='soldierFight'){
  const a=s.ship;if(a.specialCd>0)return false;
  let index=-1,best=Infinity;
  a.soldiers.forEach((e,i)=>{if(e.hp<=0)return;const d=Math.hypot(e.x-a.x,(e.y-48)-(a.y-58));if(d<best){best=d;index=i;}});
  if(index<0)return false;
  a.shots.push({x:a.x+a.face*34,y:a.y-66,vx:a.face*SPECIAL_PROJECTILE_SPEED,vy:0,life:3,delay:SPECIAL_ATTACK_RELEASE_DELAY,kind:'special',specialTarget:'soldier',targetIndex:index});
  a.specialCd=5;a.specialAnim=SPECIAL_ATTACK_ANIM_DURATION;shipSound(s,'super');return true;
 }
 if(s.phase==='spaceship'&&s.ship.agentCombatActive&&['agentFight','swordAttack'].includes(s.ship.stage)){
  const a=s.ship;if(a.specialCd>0)return false;
  let index=-1,best=Infinity;
  a.agents.forEach((e,i)=>{if(e.hp<=0)return;const d=Math.hypot(e.x-a.x,(e.y-48)-(a.y-58));if(d<best){best=d;index=i;}});
  if(index<0)return false;
  a.shots.push({x:a.x+a.face*34,y:a.y-66,vx:a.face*SPECIAL_PROJECTILE_SPEED,vy:0,life:3,delay:SPECIAL_ATTACK_RELEASE_DELAY,kind:'special',specialTarget:'agent',targetIndex:index});
  a.specialCd=5;a.specialAnim=SPECIAL_ATTACK_ANIM_DURATION;shipSound(s,'super');return true;
 }
 return false;
}

export function canAskHelp(s: S) { return s.phase === "fight" && !s.recruited && Math.abs(s.p.x - 460) < 150; }
function recruit(s: S) { s.recruited = true; s.phase = "help"; s.pt = 0; s.shots = []; s.lasers = []; s.fire = false; s.keys.e = false; }
function next(s: S, phase: S["phase"]) { s.phase = phase; s.pt = 0; }
function approach(x: number, target: number, speed: number) { return x + Math.sign(target - x) * Math.min(Math.abs(target - x), speed); }
function updateCinematic(s: S, dt: number): "continue" | null {
  const {u,p,cat} = s;
  s.shots = []; s.lasers = []; s.fire = false;
    let cameraTarget = p.x - W * 0.4;
    if (["crash","arrive","reunion","alien","speech","attack","jets","fade"].includes(s.phase)) cameraTarget = (s.phase === "crash" ? u.x : s.crashX - 70) - W * 0.55;
  s.cam += (Math.max(0, Math.min(WORLD-W, cameraTarget)) - s.cam) * Math.min(1,dt*3);
  for (const a of s.allies) a.hurt = Math.max(0,a.hurt-dt);
    switch(s.phase) {
    
    case "help": if (s.pt >= 3) { next(s,"fight"); s.msgT=0; u.cd=1; } break;
    case "crash": {
      const q = Math.min(1,s.pt/5), ease = q*q*(3-2*q);
      u.x = s.crashStart.x + (s.crashX-s.crashStart.x)*ease;
      u.y = s.crashStart.y + (GROUND-65-s.crashStart.y)*q*q + Math.sin(s.pt*18)*8*(1-q);
      if (q >= 1) { for(let i=0;i<35;i++) s.fx.push({x:u.x+(Math.random()-.5)*120,y:u.y+(Math.random()-.5)*60,life:1+Math.random(),c:i%2?"gold":"smoke"}); next(s,"arrive"); }
      break;
    }
    case "arrive": {
      // El grupo aparece junto a la nave y camina unos pasos; avanza siempre por tiempo.
      if (s.pt <= dt + 1e-6) { p.x = s.crashX - 330; p.vy = 0; s.allies.forEach((a,i)=>{ a.x = s.crashX - 400 - i*65; a.y = GROUND; a.dead = false; }); }
      p.x=approach(p.x,s.crashX-175,160*dt); p.y=GROUND; p.walk+=dt*10; p.face=1;
      for (const [i,a] of s.allies.entries()) { a.x=approach(a.x,s.crashX-250-i*65,160*dt); a.walk+=dt*10; a.hp=Math.max(1,a.hp); }
      if (s.pt>=2.2) { p.x=s.crashX-175; s.allies.forEach((a,i)=>{a.x=s.crashX-250-i*65;}); p.walk=0; cat.gone=false; cat.x=u.x-25; cat.y=GROUND; next(s,"reunion"); }
      break;
    }
    case "reunion": cat.x=approach(cat.x,p.x+22,65*dt); cat.walk+=dt*10; p.crouch=Math.abs(cat.x-p.x)<45; if(s.pt>=6){p.crouch=false;p.y=GROUND;p.vy=0;next(s,"alien");} break;
    case "alien": s.alien.reveal=Math.min(1,s.pt/3); s.alien.x=approach(s.alien.x,s.crashX-75,14*dt); s.alien.stand=Math.max(0,Math.min(1,(s.pt-3)/2)); s.alien.riseFrame=Math.min(3,Math.floor(Math.max(0,s.pt-1.5)/1.1)); if(s.pt>=4.8){s.alien.riseFrame=3;next(s,"speech");} break;
    case "speech": if(s.pt>=ALIEN_SPEECH_DURATION) next(s,"attack"); break;
    case "attack": {
      if(s.pt>.45 && s.pt<.9) s.alien.x=approach(s.alien.x,s.allies[0].x,1200*dt);
      if(s.pt>=.9) { const a=s.allies[0]; a.dead=true; a.hp=0; }
      if(s.pt>1.05 && s.pt<1.5) s.alien.x=approach(s.alien.x,s.allies[1].x,1200*dt);
      if(s.pt>=1.5) { const a=s.allies[1]; a.dead=true; a.hp=0; }
      if(s.pt>=ALIEN_ATTACK_DURATION){
        p.x=s.crashX-175;p.y=GROUND;p.vy=0;p.crouch=false;p.walk=0;p.face=1;
        s.jets.forEach((j,i)=>{j.x=s.cam-150-i*170;j.fired=[false,false];});s.jetShots=[];s.ufoHits=0;s.alienHit=false;s.alien.y=GROUND;s.alien.reveal=1;next(s,"jets");
      } break;
    }
            
        case "jets": {
      for(const jet of s.jets){
        if(s.pt>=jet.start)jet.x+=900*dt;
        if(jet.x>=u.x-260&&!jet.fired[0]){
          jet.fired[0]=true;
          for(const [target,tx,ty] of [["ufo",u.x,u.y],["alien",s.alien.x,s.alien.y]] as const){const dx=tx-(jet.x+55),dy=ty-jet.y,L=Math.hypot(dx,dy)||1,sp=1050;s.jetShots.push({x:jet.x+55,y:jet.y,vx:dx/L*sp,vy:dy/L*sp,life:2,target});}
        }
      }
      for(const shot of s.jetShots){
        if(shot.target==="alien"&&s.alien.reveal>0){const dx=s.alien.x-shot.x,dy=s.alien.y-shot.y,L=Math.hypot(dx,dy)||1;shot.vx=dx/L*1050;shot.vy=dy/L*1050;}
        shot.x+=shot.vx*dt;shot.y+=shot.vy*dt;shot.life-=dt;
        const tx=shot.target==="ufo"?u.x:s.alien.x,ty=shot.target==="ufo"?u.y:s.alien.y;
        if(shot.life>0&&Math.abs(shot.x-tx)<48&&Math.abs(shot.y-ty)<42){
          shot.life=0;
          if(shot.target==="ufo"){s.ufoHits++;for(let i=0;i<10;i++)s.fx.push({x:u.x+(Math.random()-.5)*70,y:u.y+(Math.random()-.5)*30,life:.8+Math.random()*.7,c:i%2?"gold":"smoke"});}
          else if(!s.alienHit){s.alienHit=true;for(let i=0;i<8;i++)s.fx.push({x:s.alien.x+(Math.random()-.5)*36,y:s.alien.y-35+(Math.random()-.5)*30,life:.6+Math.random()*.5,c:i%2?"gold":"smoke"});}
        }
      }
      s.jetShots=s.jetShots.filter(shot=>shot.life>0);
      if(s.alienHit)s.alien.reveal=Math.max(0,s.alien.reveal-dt);
       if(s.pt>=5.2&&s.jets.every(jet=>jet.x>WORLD+100)&&s.jetShots.length===0&&s.ufoHits>0&&s.alienHit&&s.alien.reveal===0){u.vis=false;if(s.chapter.enabled){s.chapter.truckX=s.cam-190;next(s,"aftermath");}else next(s,"fade");}
      break;
    }
    case "fade": if(s.pt>=3.5){next(s,"over");return "continue";} break;
    }
  s.fx=s.fx.filter(f=>(f.life-=dt)>0);
  return null;
}
function say(s: S, m: string, d = 2.2) { s.msg = m; s.msgT = d; }

// AWKA occupies the street left of the original world; combat coordinates stay unchanged.
export function canSkipOpeningScene(s:S){
  return s.phase==='awka'||['walk','descend','beam','rise','draw'].includes(s.phase);
}
export function skipOpeningScene(s:S):boolean{
 if(!canSkipOpeningScene(s))return false;
 s.intro.stage='done';s.intro.time=0;
 s.phase='fight';s.pt=0;s.cam=0;
 s.p.x=200;s.p.y=GROUND;s.p.vy=0;s.p.face=1;s.p.hp=100;s.p.hurt=0;s.p.crouch=false;
 s.p.armed=1;s.p.flash=0;s.p.walk=0;s.p.roll=0;s.p.rollCd=0;s.p.rollHeld=false;
 s.cat.x=150;s.cat.y=GROUND;s.cat.gone=true;s.cat.walk=0;
 s.u.x=550;s.u.y=120;s.u.hp=100;s.u.hit=0;s.u.recoil=0;s.u.tx=s.p.x+200;s.u.cd=.8;s.u.moveCd=.45;s.u.dash=0;s.u.dashDir=1;s.u.vis=true;s.u.attack='idle';s.u.windup=0;s.u.windupDuration=0;s.u.patternIndex=0;s.u.phase=1;
 s.shots=[];s.lasers=[];s.fx=[];s.fire=false;s.fireCd=0;s.keys={};
 s.recruited=false;s.pendingHelp=false;s.combatTipsTime=0;
 s.specialCd=0;s.specialAnim=0;s.msg='RECUPERÁ A TU GATO';s.msgT=1.6;
 s.allies.forEach(a=>{a.hp=100;a.hurt=0;a.cd=1;a.walk=0;a.dead=false;});
 return true;
}
export function canSkipAftermathScene(s:S){
 return s.chapter.enabled&&(
  ['crash','arrive','reunion','alien','speech','attack','jets'].includes(s.phase)||
  (s.phase==='aftermath'&&['truck','unload','trump','approach','milei','leave'].includes(s.chapter.stage))
 );
}
export function skipAftermathScene(s:S):boolean{
 if(!canSkipAftermathScene(s))return false;
 const a=s.chapter;
 s.phase='bedroom';s.pt=0;a.stage='roomFade';a.time=0;
 a.roomX=115;a.roomY=435;a.roomWalk=0;a.roomDirection='right';a.moving=false;a.computer=false;
 s.keys={};s.fire=false;s.shots=[];s.lasers=[];s.jetShots=[];s.msg='';s.msgT=0;s.u.vis=false;s.alien.reveal=0;
 return true;
}

export function newIntroState(): S {
  const s = newState(); s.phase = 'awka'; s.p.x = -650; s.cat.x = -585; s.cam = -1080; s.chapter.enabled = true; return s;
}
export function chapterAction(s: S): string | null {
  if(s.phase==='spaceship')return shipAction(s);
  if(s.phase!=='aftermath' && s.phase!=='bedroom')return null;
  const a=s.chapter;
  if(computerAvailable(s))return 'Usar computadora';
  switch(a.stage){
    case 'leave':return 'IRSE';
    case 'feed':return Math.hypot(a.roomX-775,a.roomY-451)<90?'ALIMENTAR AL GATO':null;
    case 'sleepChoice':return Math.hypot(a.roomX-520,a.roomY-360)<70?'ACOSTARSE':null;
    case 'settle':return 'DORMIR';
    case 'wakeChoice':return 'LEVANTARSE';
    case 'missing':return 'IR A BUSCAR AL GATO';
    case 'search':return a.roomX<150&&Math.abs(a.roomY-435)<65?'SALIR DE LA CASA':null;
    default:return null;
  }
}
export function interactChapter(s:S){
  if(s.phase==='spaceship'){interactShip(s);return;}
  if(!chapterAction(s))return;
  const a=s.chapter;
  if(computerAvailable(s)){a.computer=true;s.keys={};s.fire=false;return;}
  if(a.stage==='leave'){s.phase='bedroom';s.pt=0;a.stage='roomFade';}
  else if(a.stage==='feed'){a.stage='meal';a.fed=true;}
  else if(a.stage==='sleepChoice')a.stage='toBed';
  else if(a.stage==='settle'){a.stage='quiet';a.night=true;}
  else if(a.stage==='wakeChoice'){a.stage='waking';a.catGone=true;s.cat.gone=true;}
  else if(a.stage==='missing'){a.stage='search';a.searching=true;}
  else if(a.stage==='search')a.stage='exit';
  a.time=0;s.keys={};s.fire=false;
}
export function roomCanStand(x:number,y:number){
  // Feet inside the drawn floor polygon; furniture footprints remain solid.
  const polygon=[[45,435],[390,275],[665,320],[905,430],[600,535],[220,515]];
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const v=polygon[i],u=polygon[j];if(!v||!u)continue;
    const [xi=0,yi=0]=v,[xj=0,yj=0]=u;
    if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
  }
  return inside&&!(x>365&&x<655&&y<342)&&!(x<340&&y<402)&&!(x<440&&y>480)&&!(x>505&&x<725&&y>478)&&!(x>808&&y<465);
}
export function roomIsFree(s:S){return s.phase==='bedroom'&&['feed','meal','sleepChoice','search'].includes(s.chapter.stage);}
function moveRoom(s:S,dt:number,canStand=roomCanStand){
  const a=s.chapter,k=s.keys;let dx=Number(Boolean(k.r))-Number(Boolean(k.l)),dy=Number(Boolean(k.c))-Number(Boolean(k.j));
  a.moving=Boolean(dx||dy);if(!a.moving)return;
  a.roomDirection=Math.abs(dy)>0?(dy>0?'down':'up'):(dx>0?'right':'left');
  const length=Math.hypot(dx,dy)||1;dx=dx/length*145*dt;dy=dy/length*145*dt;
  if(canStand(a.roomX+dx,a.roomY))a.roomX+=dx;
  if(canStand(a.roomX,a.roomY+dy))a.roomY+=dy;
  a.roomWalk+=dt*9;
}
function updateChapter(s:S,dt:number): 'continue'|null {
  const a=s.chapter;if(a.computer)return null;a.time+=dt;s.fire=false;s.shots=[];s.lasers=[];
  a.moving=false;if(roomIsFree(s))moveRoom(s,dt);
  if(forestIsFree(s)){const dx=Number(Boolean(s.keys.r))-Number(Boolean(s.keys.l)),dy=Number(Boolean(s.keys.c))-Number(Boolean(s.keys.j)),length=Math.hypot(dx,dy)||1;a.moving=Boolean(dx||dy);if(a.moving){a.forestHasMoved=true;if(dx)a.forestFace=dx<0?-1:1;a.roomDirection=dy?(dy>0?'down':'up'):(dx>0?'right':'left');a.forestX=Math.max(0,Math.min(FOREST.abduction,a.forestX+dx/length*FOREST.speed*dt));a.forestY=Math.max(FOREST.top,Math.min(FOREST.bottom,a.forestY+dy/length*FOREST.speed*dt));a.roomWalk+=dt*10;}}
  if(s.keys.e&&!a.eHeld)interactChapter(s);a.eHeld=Boolean(s.keys.e);
  const advance=(stage:typeof a.stage)=>{a.stage=stage;a.time=0;};
  switch(a.stage){
    case 'truck': a.truckX=approach(a.truckX,s.crashX-440,145*dt);if(a.time>=4)advance('unload');break;
    case 'unload': if(a.time>=4.2)advance('trump');break;
    case 'trump': if(a.time>=4.8)advance('approach');break;
    case 'approach': if(a.time>=2.2)advance('milei');break;
    case 'milei': if(a.time>=4)advance('leave');break;
    case 'roomFade': if(a.time>=2.4)advance('feed');break;
    case 'feed': break;
    case 'meal': if(a.time>=3.5)advance('sleepChoice');break;
    case 'toBed': if(a.time>=1.6)advance('settle');break;
    case 'quiet': if(a.time>=3)advance('light');break;
    case 'light': if(a.time>=8)advance('wakeChoice');break;
    case 'waking': if(a.time>=2){a.roomX=520;a.roomY=360;advance('missing');}break;
    case 'search':break;
    case 'exit':a.roomX=approach(a.roomX,55,70*dt);a.roomY=approach(a.roomY,435,70*dt);a.moving=true;a.roomDirection='left';a.roomWalk+=dt*9;if(a.time>=2)advance('forestFade');break;
    case 'forestFade':if(a.time>=1.4)advance('forestRun');break;
    case 'forestRun':if(a.forestX>=FOREST.deer)advance('deer');break;
    case 'deer':if(a.time>=3.6)advance('burned');break;
    case 'burned':if(a.forestX>=FOREST.ship)advance('ship');break;
    case 'ship':if(a.forestX>=FOREST.abduction){a.forestY=GROUND;s.keys={};advance('beam');}break;
    case 'beam':if(a.time>=3)advance('lift');break;
    case 'lift':{const q=Math.min(1,a.time/6),ease=q*q*(3-2*q);a.forestY=GROUND-(GROUND-155)*ease;if(q===1)advance('vanished');break;}
    case 'vanished':if(a.time>=1.8){advance('complete');if(a.enabled)enterShip(s);else{s.phase='over';return 'continue';}}break;
  }
  return null;
}
export function introAction(s: S): string | null {
  if (s.phase !== 'awka') return null;
  return s.intro.stage === 'beer' ? 'Beber cerveza' : s.intro.stage === 'offer' ? 'Aceptar' : s.intro.stage === 'leave' ? 'Irse de la cervecería' : null;
}
export function enterShip(s:S){s.phase='spaceship';s.ship=newShip();s.ship.stage='awakening';s.keys={};s.fire=false;s.shots=[];s.lasers=[];s.cam=0;}
export function respawnAtShipCheckpoint(s:S){enterShip(s);}
export function shipIsCombat(s:S){return s.phase==='spaceship'&&(['combat','soldierFight','agentFight','agentUltimate','agentUltimateBlast','agentEnd'].includes(s.ship.stage)||(s.ship.agentCombatActive&&s.ship.stage==='swordAttack'));}
export const SOLDIER_DAMAGE_FACTOR=0.65;
export const AGENT_DAMAGE_FACTOR=0.48;
export const UFO_PLAYER_DAMAGE=12*1.4;
export const CAT_ULTIMATE_READY_DELAY=10;
export const CAT_ULTIMATE_THROW_DURATION=1.8;
export const CAT_ULTIMATE_BEAM_DURATION=4.5;
export function triggerAgentUltimate(s:S):boolean{
 if(s.phase!=='spaceship'||s.ship.stage!=='agentFight')return false;
 const a=s.ship;if(a.agentMana<100||a.agents.every(e=>e.hp<=0))return false;
 a.agentMana=0;a.agentKills=0;a.shots=[];a.bolts=[];a.roll=0;a.swordSwingRemaining=0;a.swordSwingHitApplied=true;a.vy=0;
 a.jumpHeld=false;a.fireCd=0;a.flash=0;a.specialAnim=0;a.swordAttackHeld=false;a.shake=.12;
 s.fire=false;s.keys={};shipAdvance(s,'agentUltimate');shipSound(s,'super');return true;
}
export function triggerCatUltimate(s:S):boolean{
 if(s.phase!=='spaceship'||s.ship.stage!=='soldierFight')return false;
 const a=s.ship;if(a.time<CAT_ULTIMATE_READY_DELAY||a.catUltimateUsed||a.soldiers.every(e=>e.hp<=0))return false;
 a.catUltimateUsed=true;a.shots=[];a.bolts=[];a.roll=0;a.vy=0;a.jumpHeld=false;a.fireCd=0;a.flash=0;a.specialAnim=0;
 s.fire=false;s.keys={};shipAdvance(s,'soldierUltimateThrow');shipSound(s,'super');return true;
}
export function shipIsFree(s:S){return s.phase==='spaceship'&&['labFree','crossFree','crossWalk','soldierExit','trailWalk','swordIntro','swordReady','swordEquipped','swordAttack'].includes(s.ship.stage);}
export function crossCanStand(x:number,y:number){
  const path=y>=443&&y<=516&&x>=85&&x<=860;
  const stairs=x>=143&&x<=290&&y>=333&&y<=478;
  const deck=x>=119&&x<=467&&y>=317&&y<=346;
  return (path||stairs||deck)&&!(x>=139&&x<=190&&y<328);
}
export function shipAction(s:S):string|null{
  const a=s.ship;
  if(a.stage==='labFree')return a.x<155?'SALIR DEL LABORATORIO':null;
  if(a.stage==='combat'&&a.boxBroken&&!a.armed&&a.weaponY>=SHIP.floor&&Math.abs(a.x-SHIP.boxX)<75)return 'RECOGER SUPERARMA';
  if(a.stage==='crossFree'&&s.chapter.roomX<430&&s.chapter.roomY<347)return 'CONTEMPLAR LA CRUZ';
  if(a.stage==='crossWalk'&&a.x>=650)return 'Irse de La Cruz';
  if(a.stage==='soldierExit'&&a.x>=650)return 'SEGUIR EL CAMINO';
  if(a.stage==='swordReady')return 'AGARRAR ESPADA ALIENÍGENA';
  return null;
}
export function interactShip(s:S){
  if(!shipAction(s))return;
  const a=s.ship;
  if(a.stage==='labFree')a.stage='door';
  else if(a.stage==='combat'){a.stage='pickup';a.x=SHIP.boxX;a.charge=0;}
  else if(a.stage==='crossFree'){a.stage='contemplate';s.chapter.roomX=305;s.chapter.roomY=334;}
  else if(a.stage==='crossWalk')beginSoldierEncounter(s);
  else if(a.stage==='soldierExit'){a.trailProgress=0;a.walk=0;shipAdvance(s,'trailWalk');}
  else if(a.stage==='swordReady'){a.walk=0;a.face=1;shipAdvance(s,'swordPickup');}
  a.time=0;s.keys={};s.fire=false;
}
function shipAdvance(s:S,stage:ShipStage){s.ship.stage=stage;s.ship.time=0;s.fire=false;}
function beginSoldierEncounter(s:S){
 const a=s.ship;
 a.catUltimateUsed=false;a.vy=0;a.jumpHeld=false;
 a.x=132;a.y=SHIP.floor;a.face=1;a.hp=100;a.hurt=0;a.roll=0;a.rollCd=0;a.rollHeld=false;a.push='none';a.specialCd=0;a.specialAnim=0;a.armed=false;a.charge=0;a.fireCd=0;a.flash=0;a.aimActive=false;
 a.catX=78;a.catY=SHIP.floor;a.shots=[];a.bolts=[];a.soldiers=[
  {id:0,x:710,y:SHIP.floor,hp:170,maxHp:170,role:'shield',cd:1.4,walk:0,hurt:0,deadTime:0,state:'advance'},
  {id:1,x:790,y:SHIP.floor,hp:155,maxHp:155,role:'bazooka',cd:2.7,walk:0,hurt:0,deadTime:0,state:'cover'},
  {id:2,x:845,y:SHIP.floor,hp:180,maxHp:180,role:'shield',cd:2.1,walk:0,hurt:0,deadTime:0,state:'advance'},
  {id:3,x:915,y:SHIP.floor,hp:160,maxHp:160,role:'bazooka',cd:3.8,walk:0,hurt:0,deadTime:0,state:'cover'}
 ];
 shipAdvance(s,'militaryIntro');
}
export function respawnAtSoldierCheckpoint(s:S){
 const a=s.ship;a.hp=100;a.hurt=0;a.catUltimateUsed=false;a.vy=0;a.jumpHeld=false;a.roll=0;a.rollCd=0;a.push='none';a.shots=[];a.bolts=[];a.specialCd=0;a.specialAnim=0;a.fireCd=0;a.flash=0;a.aimActive=false;a.armed=false;a.shake=0;a.x=132;a.y=SHIP.floor;a.face=1;a.catX=78;a.catY=SHIP.floor;s.keys={};s.fire=false;
 a.soldiers=[
  {id:0,x:710,y:SHIP.floor,hp:170,maxHp:170,role:'shield',cd:1.4,walk:0,hurt:0,deadTime:0,state:'advance'},
  {id:1,x:790,y:SHIP.floor,hp:155,maxHp:155,role:'bazooka',cd:2.7,walk:0,hurt:0,deadTime:0,state:'cover'},
  {id:2,x:845,y:SHIP.floor,hp:180,maxHp:180,role:'shield',cd:2.1,walk:0,hurt:0,deadTime:0,state:'advance'},
  {id:3,x:915,y:SHIP.floor,hp:160,maxHp:160,role:'bazooka',cd:3.8,walk:0,hurt:0,deadTime:0,state:'cover'}
 ];
 shipAdvance(s,'soldierFight');
}
function createSecretAgents():GroundAgent[]{return [
 {id:0,x:180,y:SHIP.floor,hp:160,maxHp:160,kind:'shield',cd:.8,walk:0,hurt:0,deadTime:0,firePose:0,face:1,state:'guard',blockFlash:0,shieldBlocks:0,shieldBreak:0,shieldDisabled:false,knockbackX:0,stagger:0},
 {id:1,x:400,y:SHIP.floor,hp:145,maxHp:145,kind:'regular',cd:1.1,walk:0,hurt:0,deadTime:0,firePose:0,face:1,state:'guard',blockFlash:0,shieldBlocks:0,shieldBreak:0,knockbackX:0,stagger:0},
 {id:2,x:740,y:SHIP.floor,hp:180,maxHp:180,kind:'shield',cd:1.4,walk:0,hurt:0,deadTime:0,firePose:0,face:-1,state:'guard',blockFlash:0,shieldBlocks:0,shieldBreak:0,shieldDisabled:false,knockbackX:0,stagger:0},
 {id:3,x:920,y:SHIP.floor,hp:155,maxHp:155,kind:'regular',cd:1.7,walk:0,hurt:0,deadTime:0,firePose:0,face:-1,state:'guard',blockFlash:0,shieldBlocks:0,shieldBreak:0,knockbackX:0,stagger:0}
];}
function beginAgentEncounter(s:S){
 const a=s.ship;a.agentCombatActive=true;a.agentMana=0;a.agentKills=0;a.agentBurned=false;a.agentBurnedTime=0;a.agentWarning=AGENT_WARNING_DURATION;a.agents=createSecretAgents();
 a.x=590;a.y=SHIP.floor;a.face=1;a.hp=100;a.hurt=0;a.vy=0;a.jumpHeld=false;a.roll=0;a.rollCd=0;a.rollHeld=false;a.specialCd=0;a.specialAnim=0;a.fireCd=0;a.flash=0;a.shake=0;a.catX=538;a.catY=SHIP.floor;a.shots=[];a.bolts=[];a.swordAttackHeld=false;a.swordSwingRemaining=0;a.swordSwingHitApplied=false;a.swordSwingSoundPlayed=false;a.swordSwingFace=1;
 shipAdvance(s,'agentEntrance');shipSound(s,'agentArrival');
}
export function respawnAtAgentCheckpoint(s:S){beginAgentEncounter(s);s.keys={};s.fire=false;}
function shipSound(s:S,event:string){s.ship.sounds.push(event);}
type AgentDamageResult = 'hit'|'blocked'|'defeated';
function spawnAgentShieldBlockFx(s:S,e:GroundAgent,power=1){
 const x=e.x+(e.face??-1)*38,y=e.y-62,life=.52;
 s.fx.push({x,y,life,maxLife:life,c:'light',shape:'ring',size:27+power*8,glow:true});
 s.fx.push({x,y,life:.34,maxLife:.34,c:'energy',shape:'ring',size:42+power*10,glow:true});
 for(let i=0;i<16;i++){
  const angle=i/16*Math.PI*2+s.t*.8,speed=(155+(i%5)*34)*power,duration=.38+(i%4)*.055;
  s.fx.push({x,y,life:duration,maxLife:duration,c:i%3===0?'light':'energy',shape:'spark',size:4+(i%3)*.9,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,glow:true});
 }
}
function spawnAgentShieldBreakFx(s:S,e:GroundAgent){
 const x=e.x+(e.face??-1)*34,y=e.y-62;
 for(let i=0;i<16;i++){
  const angle=i/16*Math.PI*2,speed=150+(i%4)*38,duration=.42+(i%3)*.06;
  s.fx.push({x,y,life:duration,maxLife:duration,c:'light',shape:'spark',size:4+(i%3),vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,glow:true});
 }
}
function damageAgent(s:S,e:GroundAgent,damage:number,hurt=.4,attackDirection=-1,blockPressure=1):AgentDamageResult{
 if(e.hp<=0)return 'hit';
 const incoming=Math.sign(attackDirection)||1;
 const facingAttacker=(e.face??-1)===-incoming;
 const shieldFacing=e.kind==='shield'&&!e.shieldDisabled&&(e.shieldBreak??0)<=0&&facingAttacker;
 // La R desactiva definitivamente la protección del agente alcanzado.
 if(e.kind==='shield'&&blockPressure>=2){
  e.shieldDisabled=true;e.shieldBlocks=0;e.shieldBreak=AGENT_SHIELD_BREAK_DURATION;
  e.blockFlash=Math.max(e.blockFlash??0,.52);e.stagger=Math.max(e.stagger??0,.18);e.state='hit';
  shipSound(s,'shieldBreak');spawnAgentShieldBlockFx(s,e,1.25);spawnAgentShieldBreakFx(s,e);
  if(shieldFacing){shipSound(s,'shieldBlock');return 'blocked';}
 }
 if(e.kind==='shield'&&!e.shieldDisabled&&(e.shieldBreak??0)<=0&&facingAttacker){
  e.shieldBlocks=(e.shieldBlocks??0)+blockPressure;e.blockFlash=Math.max(e.blockFlash??0,.52);e.stagger=Math.max(e.stagger??0,.18);e.state='hit';
  shipSound(s,'shieldBlock');spawnAgentShieldBlockFx(s,e,1);
  if(e.shieldBlocks>=AGENT_SHIELD_BLOCKS_TO_BREAK){
   e.shieldBlocks=0;e.shieldBreak=AGENT_SHIELD_BREAK_DURATION;
   shipSound(s,'shieldBreak');spawnAgentShieldBreakFx(s,e);
  }
  return 'blocked';
 }
 e.hp=Math.max(0,e.hp-damage);e.hurt=Math.max(e.hurt,hurt);e.state='hit';
 e.stagger=Math.max(e.stagger??0,.18);
 e.knockbackX=Math.max(-210,Math.min(210,(e.knockbackX??0)+incoming*(105+Math.min(damage,45)*1.7)));
 if(e.hp===0){e.deadTime=.001;s.ship.agentKills++;s.ship.agentMana=Math.min(100,s.ship.agentKills*50);shipSound(s,'agentDefeated');return 'defeated';}
 shipSound(s,'agentHit');return 'hit';
}
function shipHit(s:S,damage:number){const a=s.ship;if(a.hurt>0||a.roll>0)return;a.hp=Math.max(0,a.hp-damage);a.hurt=.8;a.shake=.3;shipSound(s,'impact');}
function defeat(s:S,e:ShipEnemy){e.hp=0;e.deadTime=.001;shipSound(s,'impact');}
function spawnCombatImpact(s:S,x:number,y:number,power=1){
 const life=.28;s.fx.push({x,y,life,maxLife:life,c:'energy',shape:'ring',size:7+power*5});
 for(let i=0,n=Math.round(8+power*5);i<n;i++){const angle=i/n*Math.PI*2+s.t*1.7,speed=(62+(i%4)*24)*power,duration=.22+(i%4)*.055;s.fx.push({x,y,life:duration,maxLife:duration,c:i%4===0?'light':'energy',shape:'spark',size:1.4+(i%3)*.7,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed});}
 for(let i=0;i<Math.round(power*4);i++){const angle=i*2.399+s.t*2,r=8+(i%3)*8,duration=.36+(i%3)*.08;s.fx.push({x:x+Math.cos(angle)*r,y:y+Math.sin(angle)*r,life:duration,maxLife:duration,c:'gold',shape:'dust',size:2+i%3});}
}
function spawnSpecialImpact(s:S,x:number,y:number,power=1){
 spawnCombatImpact(s,x,y,1.35*power);
 // Dos ondas de choque superpuestas y un destello central.
 for(const [size,life,color] of [[34,.34,'light'],[66,.52,'energy']] as const){
  s.fx.push({x,y,life,maxLife:life,c:color,shape:'ring',size:size*power});
 }
 const count=18;
 for(let i=0;i<count;i++){
  const angle=i/count*Math.PI*2+s.t*.55,speed=(88+(i%5)*24)*power,duration=.3+(i%4)*.075;
  s.fx.push({x,y,life:duration,maxLife:duration,c:i%6===0?'gold':i%4===0?'light':'energy',shape:'spark',size:2+(i%3)*.75,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed});
 }
 for(let i=0;i<7;i++){
  const angle=i*2.399+s.t*1.3,speed=(28+(i%4)*14)*power,duration=.38+(i%3)*.08;
  s.fx.push({x:x+Math.cos(angle)*5,y:y+Math.sin(angle)*4,life:duration,maxLife:duration,c:'energy',shape:'dust',size:2.5+(i%3),vx:Math.cos(angle)*speed,vy:-20-(i%4)*12});
 }
 if(s.phase==='spaceship')s.ship.shake=Math.max(s.ship.shake,.14);
}
function spawnShipEnemyHitFx(s:S,x:number,y:number,power=1){
 const life=.22;
 s.fx.push({x,y,life,maxLife:life,c:'light',shape:'ring',size:7+power*4});
 for(let i=0;i<7;i++){
  const angle=i/7*Math.PI*2+s.t*1.3,speed=(56+(i%3)*20)*power,duration=.18+(i%3)*.045;
  s.fx.push({x,y,life:duration,maxLife:duration,c:i%3===0?'light':'energy',shape:'spark',size:1.6+(i%2)*.6,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed});
 }
}
function damageShipEnemy(s:S,e:ShipEnemy,damage:number,direction:number,power=1,showFx=true){
 if(e.hp<=0)return;
 e.hp=Math.max(0,e.hp-damage);
 e.hurt=Math.max(e.hurt,.38*power);
 e.stagger=Math.max(e.stagger??0,.14*power);
 const impulse=(95+Math.min(damage,16)*3.4)*power;
 const next=(e.knockbackX??0)+(Math.sign(direction)||-1)*impulse;
 e.knockbackX=Math.max(-220,Math.min(220,next));
 // A hit interrupts the psychic enemy's charge instead of letting it finish through the impact.
 e.windup=0;
 if(e.hp<=0)defeat(s,e);
 else if(showFx)spawnShipEnemyHitFx(s,e.x,e.y-48,power);
}
function spawnSwordStrikeFx(s:S,x:number,y:number){
 const ringLife=.42;s.fx.push({x,y,life:ringLife,maxLife:ringLife,c:'energy',shape:'ring',size:12});
 const count=22,groundY=SHIP.floor-5;
 for(let i=0;i<count;i++){
  const angle=Math.PI+(i/(count-1))*Math.PI,speed=86+(i%5)*25,duration=.42+(i%4)*.09;
  s.fx.push({x:x+(Math.random()-.5)*14,y:groundY-Math.random()*7,life:duration,maxLife:duration,c:'energy',shape:'spark',size:2+(i%3)*.65,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed*.72-18});
 }
 for(let i=0;i<9;i++){
  const angle=i*2.399+s.t*1.3,speed=28+(i%4)*17,duration=.34+(i%3)*.1;
  s.fx.push({x:x+Math.cos(angle)*5,y:groundY+Math.sin(angle)*2,life:duration,maxLife:duration,c:'energy',shape:'dust',size:2+(i%3)*.8,vx:Math.cos(angle)*speed,vy:-24-(i%4)*13});
 }
}
function beginSwordSwing(s:S){
 const a=s.ship;
 if(a.swordSwingRemaining>0)return;
 a.swordSwingRemaining=SWORD_PRIMARY_DURATION;
 a.swordSwingHitApplied=false;
 a.swordSwingSoundPlayed=false;
 a.swordSwingFace=a.face;
}
function applySwordStrike(s:S){
 const a=s.ship;
 let connected=false;
 if(a.agentCombatActive){
  for(const e of a.agents){
   if(e.hp<=0||(e.x-a.x)*a.swordSwingFace<-12||Math.abs(e.x-a.x)>SWORD_PRIMARY_RANGE)continue;
   const result=damageAgent(s,e,SWORD_PRIMARY_DAMAGE,.42,Math.sign(e.x-a.x)||a.swordSwingFace);
   if(result!=='blocked')spawnSwordStrikeFx(s,e.x,e.y-52);
   connected=true;
  }
 }else{
  for(const enemy of a.enemies){
   if(enemy.hp<=0||(enemy.x-a.x)*a.swordSwingFace<-12||Math.abs(enemy.x-a.x)>SWORD_PRIMARY_RANGE)continue;
   enemy.hp=Math.max(0,enemy.hp-SWORD_PRIMARY_DAMAGE);enemy.hurt=.4;
   if(enemy.hp===0)enemy.deadTime=.001;
   spawnSwordStrikeFx(s,enemy.x,enemy.y-48);connected=true;
  }
  for(const soldier of a.soldiers){
   if(soldier.hp<=0||(soldier.x-a.x)*a.swordSwingFace<-12||Math.abs(soldier.x-a.x)>SWORD_PRIMARY_RANGE)continue;
   soldier.hp=Math.max(0,soldier.hp-SWORD_PRIMARY_DAMAGE);soldier.hurt=.4;
   if(soldier.hp===0)soldier.deadTime=.001;
   spawnSwordStrikeFx(s,soldier.x,soldier.y-48);connected=true;
  }
 }
 if(connected)a.shake=Math.max(a.shake,.12);
}
function releaseAgentUltimate(s:S){
  const a=s.ship,cx=Math.max(65,Math.min(W-65,a.x+a.face*65)),cy=SHIP.floor-118;
  a.bolts=[];a.shots=[];a.agentMana=0;a.agentBurned=true;a.agentBurnedTime=0;
  // La descarga alcanza a todos y deja cuatro cuerpos calcinados en el suelo.
  for(const e of a.agents){
    e.hp=0;e.hurt=1;e.state='hit';e.deadTime=0;
    const hitLife=.95;s.fx.push({x:e.x,y:e.y-48,life:hitLife,maxLife:hitLife,c:'energy',shape:'ring',size:46});
    for(let i=0;i<22;i++){
      const angle=i/22*Math.PI*2,speed=72+(i%6)*36,duration=.62+(i%4)*.16;
      s.fx.push({x:e.x,y:e.y-55,life:duration,maxLife:duration,c:i%5===0?'light':'energy',shape:'spark',size:2.5+(i%3),vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed});
    }
  }
  for(const [size,life] of [[48,1.1],[110,1.45],[190,1.8],[300,2.1]] as const)s.fx.push({x:cx,y:cy,life,maxLife:life,c:'energy',shape:'ring',size});
  for(let i=0;i<96;i++){
    const angle=i/96*Math.PI*2+(i%3)*.035,speed=170+(i%7)*44,duration=.75+(i%5)*.2;
    s.fx.push({x:cx,y:cy,life:duration,maxLife:duration,c:i%7===0?'light':'energy',shape:'spark',size:2+(i%4)*.75,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed});
  }
  for(let i=0;i<48;i++){
    const angle=i*2.399,speed=32+(i%7)*18,duration=1.15+(i%4)*.22;
    s.fx.push({x:cx+Math.cos(angle)*22,y:SHIP.floor-4,life:duration,maxLife:duration,c:i%4===0?'smoke':'energy',shape:'dust',size:3+(i%4),vx:Math.cos(angle)*speed,vy:-36-(i%5)*18});
  }
  shipAdvance(s,'agentUltimateBlast');a.shake=1.25;shipSound(s,'ultimateExplosion');
}
function syncUfoPhase(s:S){
 const u=s.u,next=u.hp>66?1:u.hp>33?2:3;
 if(next!==u.phase){u.phase=next;u.patternIndex=0;}
}
function hitUfo(s:S,damage:number,x:number,y:number){
 const u=s.u;if(u.hp<=0)return;
 u.hp=Math.max(0,u.hp-damage);u.hit=.12;u.recoil=.18;
 s.fx.push({x,y,life:.38,c:'energy'});
 if(damage>=SPECIAL_ATTACK_UFO_DAMAGE-.01)spawnSpecialImpact(s,x,y,1.05);
 else spawnCombatImpact(s,x,y,damage>=10?1.8:1);
 if(u.hp<=0){
  u.hp=0;u.attack='idle';u.windup=0;s.pt=0;s.lasers=[];s.fire=false;
  if(s.recruited){s.phase='crash';s.crashStart={x:u.x,y:u.y};s.shots=[];}else s.phase='boom';
  for(let i=0;i<26;i++)s.fx.push({x:u.x+(Math.random()-.5)*120,y:u.y+(Math.random()-.5)*50,life:.5+Math.random(),c:i%2?'gold':'light'});
 }
}
function startShipCombat(s:S){const a=s.ship;shipAdvance(s,'combat');a.x=145;a.y=SHIP.floor;a.enemies=[340,550,700,790].map((x,i)=>({x,y:SHIP.floor,hp:32,kind:i===2?'psychic':'direct',cd:3+i*1.4,windup:0,hurt:0,deadTime:0,face:-1}));shipSound(s,'door');}
function superShot(s:S){
  const a=s.ship;a.beam=.65;a.beamCd=1;a.charge=0;a.shake=.65;
  a.beamX=a.x+a.face*50;a.beamY=a.y-64;
  const alive=a.enemies.filter(e=>e.hp>0);const target=alive.sort((l,r)=>Math.abs(l.x-a.x)-Math.abs(r.x-a.x))[0];
  a.beamTx=target?target.x:SHIP.reactorX;a.beamTy=target?target.y-48:SHIP.reactorY;
  if(a.aimActive){a.beamTx=a.aimX;a.beamTy=a.aimY;}
  const dx=a.beamTx-a.beamX,dy=a.beamTy-a.beamY,L=Math.hypot(dx,dy)||1;
  for(const e of a.enemies){const ex=e.x-a.beamX,ey=e.y-48-a.beamY,along=(ex*dx+ey*dy)/L,dist=Math.abs(ex*dy-ey*dx)/L;if(e.hp>0&&along>0&&dist<62)defeat(s,e);}
  const rx=SHIP.reactorX-a.beamX,ry=SHIP.reactorY-a.beamY;
  const reactorHit=(rx*dx+ry*dy)>0&&Math.abs(rx*dy-ry*dx)/L<82;
  if(reactorHit&&a.reactorHp>0){
    a.reactorHp=Math.max(0,a.reactorHp-25);a.reactorHit=.7;shipSound(s,'corehit');
    if(a.reactorHp===0){shipAdvance(s,'overload');a.enemies.forEach(e=>{if(e.hp>0)defeat(s,e);});a.bolts=[];a.shots=[];shipSound(s,'explosion');}
  }
  shipSound(s,'super');
}
function updateShip(s:S,dt:number):'continue'|'lose'|null{
  const a=s.ship;a.time+=dt;if(a.agentBurned)a.agentBurnedTime+=dt;a.hurt=Math.max(0,a.hurt-dt);a.shake=Math.max(0,a.shake-dt);a.beam=Math.max(0,a.beam-dt);a.beamCd=Math.max(0,a.beamCd-dt);a.flash=Math.max(0,a.flash-dt);a.rollCd=Math.max(0,a.rollCd-dt);a.specialCd=Math.max(0,a.specialCd-dt);a.specialAnim=Math.max(0,a.specialAnim-dt);a.agentWarning=Math.max(0,a.agentWarning-dt);a.reactorHit=Math.max(0,a.reactorHit-dt);
  if(s.keys.e&&!a.eHeld)interactShip(s);a.eHeld=Boolean(s.keys.e);
  for(const e of a.enemies){e.hurt=Math.max(0,e.hurt-dt);e.stagger=Math.max(0,(e.stagger??0)-dt);if(e.hp<=0)e.deadTime+=dt;}
  for(const e of a.agents){e.hurt=Math.max(0,e.hurt-dt);e.firePose=Math.max(0,e.firePose-dt);e.blockFlash=Math.max(0,(e.blockFlash??0)-dt);e.shieldBreak=Math.max(0,(e.shieldBreak??0)-dt);e.stagger=Math.max(0,(e.stagger??0)-dt);if(e.hp<=0)e.deadTime+=dt;}
  if(a.swordSwingRemaining>0){
    a.swordSwingRemaining=Math.max(0,a.swordSwingRemaining-dt);
    const elapsed=SWORD_PRIMARY_DURATION-a.swordSwingRemaining;
    if(!a.swordSwingSoundPlayed&&elapsed>=SWORD_PRIMARY_SOUND_TIME){
      a.swordSwingSoundPlayed=true;shipSound(s,'swordPrimary');
    }
    if(!a.swordSwingHitApplied&&elapsed>=SWORD_PRIMARY_IMPACT_TIME){
      a.swordSwingHitApplied=true;applySwordStrike(s);
    }
  }
  const timed=(seconds:number,stage:ShipStage)=>{if(a.time>=seconds)shipAdvance(s,stage);};
  switch(a.stage){
    case 'awakening':timed(2.2,'verdict');break;
    case 'verdict':timed(6,'catEntry');break;
    case 'catEntry':a.catX=approach(a.catX,280,90*dt);timed(2.4,'eyeCharge');break;
    case 'eyeCharge':if(a.time>=2){shipAdvance(s,'rescue');shipSound(s,'laser');}break;
    case 'rescue':a.labDead=Math.min(1,a.time/1.8);if(a.time>=.2&&a.time-dt<.2)shipSound(s,'impact');timed(2.8,'rise');break;
    case 'rise':if(a.time>=2.3){a.x=480;a.y=SHIP.floor;shipAdvance(s,'labFree');}break;
    case 'labFree':{const move=(s.keys.r?1:0)-(s.keys.l?1:0);a.x=Math.max(90,Math.min(870,a.x+move*180*dt));if(move){a.face=move;a.walk+=dt*9;}a.catX=approach(a.catX,a.x+55,170*dt);break;}
    case 'door':if(a.time>=1.2)startShipCombat(s);break;
    case 'combat':{
      const move=(s.keys.r?1:0)-(s.keys.l?1:0),rollKey=Boolean(s.keys['roll']);
      if(rollKey&&!a.rollHeld&&a.rollCd===0&&a.push==='none'&&a.y===SHIP.floor){a.roll=SHIP.rollTime;a.rollCd=SHIP.rollTime+SHIP.rollCooldown;a.rollFace=move||a.face;shipSound(s,'roll');}
      a.rollHeld=rollKey;
      if(a.push!=='none'){
        a.pushTime+=dt;
        if(a.push==='lean'&&a.pushTime>=.45){a.push='flight';a.pushTime=0;a.pushVx=Math.sign(a.x-a.pushFrom||-1)*190;a.pushVy=-220;}
        else if(a.push==='flight'){a.pushVx+=Math.sign(a.pushVx)*1200*dt;a.x+=a.pushVx*dt;a.y+=a.pushVy*dt;a.pushVy+=210*dt;if(a.x<=SHIP.left||a.x>=SHIP.right){a.x=Math.max(SHIP.left,Math.min(SHIP.right,a.x));a.push='wall';a.pushTime=0;a.shake=.55;shipHit(s,9);}}
        else if(a.push==='wall'&&a.pushTime>=.18){a.push='fall';a.pushTime=0;a.pushVy=60;}
        else if(a.push==='fall'){a.pushVy+=900*dt;a.y=Math.min(SHIP.floor,a.y+a.pushVy*dt);if(a.y===SHIP.floor){a.push='none';a.hurt=1;}}
      }else if(a.roll>0){a.roll=Math.max(0,a.roll-dt);a.x=Math.max(SHIP.left,Math.min(SHIP.right,a.x+a.rollFace*420*dt));a.y=SHIP.floor;a.face=a.rollFace;}
      else{a.x=Math.max(SHIP.left,Math.min(SHIP.right,a.x+move*210*dt));if(move){a.face=move;a.walk+=dt*10;}}
      if(a.boxBroken&&!a.armed){a.weaponVy+=650*dt;a.weaponY=Math.min(SHIP.floor,a.weaponY+a.weaponVy*dt);}
      for(const e of a.enemies){
        if(e.hp<=0)continue;
        e.face=a.x>e.x?1:-1;
        e.cd-=dt;
        if(Math.abs(e.knockbackX??0)>.5){
          e.x=Math.max(230,Math.min(850,e.x+(e.knockbackX??0)*dt));
          const remainingKnockback=(e.knockbackX??0)*Math.max(0,1-dt*10);
          e.knockbackX=Math.abs(remainingKnockback)<6?0:remainingKnockback;
        }
        if((e.stagger??0)>0){e.windup=0;continue;}
        if(e.kind==='direct'){
          e.x=Math.max(230,Math.min(850,e.x+Math.sin(s.t+e.x*.001)*32*dt));
          if(e.cd<=0){const dx=a.x-e.x,dy=a.y-45-(e.y-52),L=Math.hypot(dx,dy)||1;a.bolts.push({x:e.x,y:e.y-52,vx:dx/L*270,vy:dy/L*270,life:4});e.cd=2.8;shipSound(s,'laser');}
        }else if(e.cd<=0){
          e.windup+=dt;
          if(e.windup>=1){if(a.roll===0&&a.push==='none'){a.push='lean';a.pushTime=0;a.pushFrom=e.x;shipSound(s,'psychic');}e.windup=0;e.cd=7;}
        }
      }
      a.fireCd-=dt;
      if(s.fire&&a.push==='none'&&a.roll===0){
        if(a.armed){a.charge=Math.min(SHIP.chargeTime,a.charge+dt);if(a.charge>=SHIP.chargeTime&&a.beamCd===0)superShot(s);}
        else if(a.fireCd<=0){const target=a.enemies.filter(e=>e.hp>0).sort((l,r)=>Math.abs(l.x-a.x)-Math.abs(r.x-a.x))[0];const tx=a.aimActive&&!a.boxBroken?a.aimX:target?.x??SHIP.boxX,ty=a.aimActive&&!a.boxBroken?a.aimY:target?target.y-48:SHIP.boxY;const dx=tx-a.x,dy=ty-(a.y-58),L=Math.hypot(dx,dy)||1;a.face=dx>=0?1:-1;a.shots.push({x:a.x,y:a.y-58,vx:dx/L*700,vy:dy/L*700,life:1.5});a.fireCd=.22;a.flash=.08;shipSound(s,'pistol');}
      }else a.charge=Math.max(0,a.charge-dt*2);
      for(const b of a.shots){
        if(b.kind==='special'){
          if((b.delay??0)>0){b.x=a.x+a.face*34;b.y=a.y-66;b.delay=Math.max(0,(b.delay??0)-dt);continue;}
          let target=b.targetIndex===undefined?undefined:a.enemies[b.targetIndex];
          if(!target||target.hp<=0){let index=-1,best=Infinity;for(let i=0;i<a.enemies.length;i++){const e=a.enemies[i];if(e&&e.hp>0){const d=Math.hypot(e.x-b.x,(e.y-48)-b.y);if(d<best){best=d;index=i;target=e;}}}b.targetIndex=index;}
          if(!target||target.hp<=0){b.life=0;continue;}
          const dx=target.x-b.x,dy=(target.y-48)-b.y,L=Math.hypot(dx,dy)||1;b.vx=dx/L*SPECIAL_PROJECTILE_SPEED;b.vy=dy/L*SPECIAL_PROJECTILE_SPEED;
          if(L<40+SPECIAL_PROJECTILE_SPEED*dt){b.life=0;damageShipEnemy(s,target,SPECIAL_ATTACK_SHIP_DAMAGE,Math.sign(b.vx)||a.face,1.25,false);spawnSpecialImpact(s,target.x,target.y-48,1);}
          else{b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;}
          continue;
        }
        b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;
        if(!a.boxBroken&&Math.abs(b.x-SHIP.boxX)<32&&Math.abs(b.y-SHIP.boxY)<30){b.life=0;a.boxHp--;shipSound(s,'impact');if(a.boxHp<=0){a.boxBroken=true;a.aimActive=false;shipSound(s,'break');a.shake=.25;}}
        for(const e of a.enemies)if(b.life>0&&e.hp>0&&Math.abs(b.x-e.x)<25&&Math.abs(b.y-(e.y-48))<50){b.life=0;damageShipEnemy(s,e,4,Math.sign(b.vx)||a.face);}
      }
      for(const b of a.bolts){b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;if(Math.abs(b.x-a.x)<23&&Math.abs(b.y-(a.y-50))<48){b.life=0;shipHit(s,5);}}
      a.shots=a.shots.filter(b=>b.life>0);a.bolts=a.bolts.filter(b=>b.life>0);
      if(a.hp===0)return 'lose';break;
    }
    case 'pickup':if(a.time>=2.4){a.armed=true;shipAdvance(s,'combat');shipSound(s,'pickup');}break;
    case 'overload':a.shake=.18+a.time*.06;if(a.time>=4){shipAdvance(s,'emergency');shipSound(s,'explosion');a.bolts=[];a.shots=[];}break;
    case 'emergency':a.shake=.2+a.time*.045;if(a.time>=9){shipAdvance(s,'impact');shipSound(s,'explosion');}break;
    case 'impact':if(a.time>=1.8){shipAdvance(s,'crossRise');s.chapter.roomX=730;s.chapter.roomY=480;s.chapter.roomDirection='left';a.catX=790;a.catY=485;}break;
    case 'crossRise':timed(CROSS_RISE_DURATION,'crossFree');break;
    case 'crossFree':s.chapter.moving=false;moveRoom(s,dt,crossCanStand);a.catX=approach(a.catX,s.chapter.roomX+52,170*dt);a.catY=approach(a.catY,s.chapter.roomY+5,170*dt);break;
    case 'contemplate':a.catX=approach(a.catX,359,95*dt);a.catY=approach(a.catY,338,95*dt);if(a.time>=6)shipAdvance(s,'crossSunset');break;
    case 'crossSunset':if(a.time>=7){a.x=112;a.y=SHIP.floor;a.face=1;a.catX=60;a.catY=SHIP.floor;shipAdvance(s,'crossWalk');}break;
    case 'crossWalkIntro':a.x=approach(a.x,665,158*dt);a.face=1;a.walk+=dt*9;a.catX=approach(a.catX,a.x-58,190*dt);a.catY=approach(a.catY,SHIP.floor,190*dt);if(a.x>=664)shipAdvance(s,'crossWalk');break;
    case 'crossWalk':{const move=(s.keys.r?1:0)-(s.keys.l?1:0);a.x=Math.max(65,Math.min(875,a.x+move*175*dt));if(move){a.face=move;a.walk+=dt*9;}a.catX=approach(a.catX,a.x-a.face*58,190*dt);a.catY=approach(a.catY,SHIP.floor,190*dt);break;}
    case 'militaryIntro':if(a.time>=2.2)shipAdvance(s,'soldierFight');break;
    case 'soldierFight':{
      const move=(s.keys.r?1:0)-(s.keys.l?1:0),rollKey=Boolean(s.keys['roll']);
      const jumpKey=Boolean(s.keys.j);
      if(jumpKey&&!a.jumpHeld&&a.y>=SHIP.floor-.01){a.vy=-560;shipSound(s,'jump');}
      a.jumpHeld=jumpKey;
      if(a.vy!==0||a.y<SHIP.floor){a.vy+=1500*dt;a.y=Math.min(SHIP.floor,a.y+a.vy*dt);if(a.y>=SHIP.floor){a.y=SHIP.floor;a.vy=0;}}
      if(rollKey&&!a.rollHeld&&a.rollCd===0&&a.y===SHIP.floor){a.roll=SHIP.rollTime;a.rollCd=SHIP.rollTime+SHIP.rollCooldown;a.rollFace=move||a.face;shipSound(s,'roll');}
      a.rollHeld=rollKey;
      if(a.roll>0){a.roll=Math.max(0,a.roll-dt);a.x=Math.max(55,Math.min(610,a.x+a.rollFace*420*dt));a.face=a.rollFace;}
      else{a.x=Math.max(55,Math.min(610,a.x+move*205*dt));if(move){a.face=move;a.walk+=dt*10;}}
      a.catX=approach(a.catX,a.x-a.face*55,190*dt);a.catY=approach(a.catY,SHIP.floor,190*dt);
      for(const e of a.soldiers){
        if(e.hp<=0){e.state='cover';e.deadTime+=dt;continue;}
        e.hurt=Math.max(0,e.hurt-dt);e.firePose=Math.max(0,(e.firePose??0)-dt);e.cd-=dt;
        if(e.role==='shield'){
          const stop=a.x+175+(e.id===2?56:0);
          if(e.x>stop){e.x=approach(e.x,stop,48*dt);e.walk+=dt*7;e.state=e.hurt>0?'hit':'advance';}
          else if(e.cd<=0){
            const dx=a.x-e.x,dy=(a.y-44)-(e.y-52),L=Math.hypot(dx,dy)||1;
            a.bolts.push({x:e.x-22,y:e.y-52,vx:dx/L*390,vy:dy/L*390,life:3,kind:'rifle'});
            e.cd=1.75+(e.id===2 ? 0.35 : 0);e.firePose=.42;e.state='fire';shipSound(s,'laser');
          }else e.state=e.hurt>0?'hit':(e.firePose??0)>0?'fire':'cover';
        }else{
          if(e.cd<=0){
            const dx=a.x-e.x,dy=(a.y-42)-(e.y-50),L=Math.hypot(dx,dy)||1;
            a.bolts.push({x:e.x-32,y:e.y-54,vx:dx/L*245,vy:dy/L*245,life:3.5,kind:'rocket'});
            e.cd=3.6+(e.id===3 ? 0.45 : 0);e.firePose=.55;e.state='fire';shipSound(s,'explosion');
          }else e.state=e.hurt>0?'hit':(e.firePose??0)>0?'fire':'cover';
        }
      }
      a.fireCd-=dt;
      if(s.fire&&a.roll===0&&a.fireCd<=0){
        const alive=a.soldiers.filter(e=>e.hp>0);
        const target=a.aimActive&&alive.length?alive.reduce((best,e)=>Math.hypot(e.x-a.aimX,(e.y-50)-a.aimY)<Math.hypot(best.x-a.aimX,(best.y-50)-a.aimY)?e:best):alive.sort((l,r)=>Math.abs(l.x-a.x)-Math.abs(r.x-a.x))[0];
        if(target&&target.hp>0){const tx=a.aimActive?a.aimX:target.x,ty=a.aimActive?a.aimY:target.y-58,dx=tx-a.x,dy=ty-(a.y-58),L=Math.hypot(dx,dy)||1;a.face=dx>=0?1:-1;a.shots.push({x:a.x+a.face*22,y:a.y-58,vx:dx/L*760,vy:dy/L*760,life:1.5});a.flash=.08;shipSound(s,'pistol');}
        a.fireCd=.28;
      }
      for(const b of a.shots){
        if(b.kind==='special'&&b.specialTarget==='soldier'){
          if((b.delay??0)>0){b.x=a.x+a.face*34;b.y=a.y-66;b.delay=Math.max(0,(b.delay??0)-dt);continue;}
          let target=b.targetIndex===undefined?undefined:a.soldiers[b.targetIndex];
          if(!target||target.hp<=0){let index=-1,best=Infinity;for(let i=0;i<a.soldiers.length;i++){const e=a.soldiers[i];if(e&&e.hp>0){const d=Math.hypot(e.x-b.x,(e.y-50)-b.y);if(d<best){best=d;index=i;target=e;}}}b.targetIndex=index;}
          if(!target||target.hp<=0){b.life=0;continue;}
          const dx=target.x-b.x,dy=(target.y-50)-b.y,L=Math.hypot(dx,dy)||1;b.vx=dx/L*SPECIAL_PROJECTILE_SPEED;b.vy=dy/L*SPECIAL_PROJECTILE_SPEED;
          if(L<42+SPECIAL_PROJECTILE_SPEED*dt){b.life=0;target.hp=Math.max(0,target.hp-42);target.hurt=.45;if(target.hp<=0){target.deadTime=.001;shipSound(s,'impact');}spawnSpecialImpact(s,target.x,target.y-50,1.05);}
          else{b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;}
          continue;
        }
        b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;
        for(const e of a.soldiers)if(b.life>0&&e.hp>0&&Math.abs(b.x-e.x)<31&&Math.abs(b.y-(e.y-55))<68){b.life=0;e.hp=Math.max(0,e.hp-12);e.hurt=.32;e.state='hit';if(e.hp<=0){e.deadTime=.001;shipSound(s,'impact');}s.fx.push({x:e.x,y:e.y-54,life:.35,c:'energy'});}
      }
      for(const b of a.bolts){b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;const hit=Math.abs(b.x-a.x)<(b.kind==='rocket'?33:22)&&Math.abs(b.y-(a.y-46))<(b.kind==='rocket'?48:32);if(b.life>0&&hit){b.life=0;shipHit(s,(b.kind==='rocket'?32:16)*SOLDIER_DAMAGE_FACTOR);if(b.kind==='rocket')for(let i=0;i<9;i++)s.fx.push({x:a.x+(Math.random()-.5)*55,y:a.y-35+(Math.random()-.5)*48,life:.35+Math.random()*.4,c:i%2?'gold':'red'});}}
      a.shots=a.shots.filter(b=>b.life>0);a.bolts=a.bolts.filter(b=>b.life>0);a.flash=Math.max(0,a.flash-dt);
      if(a.hp===0)return 'lose';
      if(a.soldiers.every(e=>e.hp<=0))shipAdvance(s,'soldierEnd');
      break;
    }
    case 'soldierUltimateThrow':if(a.time>=CAT_ULTIMATE_THROW_DURATION)shipAdvance(s,'soldierUltimateAscend');break;
    case 'soldierUltimateAscend':if(a.time>=.72){for(const e of a.soldiers){if(e.hp>0){e.hp=0;e.deadTime=.001;e.state='hit';}}a.bolts=[];a.shots=[];shipAdvance(s,'soldierUltimateBeam');shipSound(s,'laser');shipSound(s,'ultimateExplosion');}break;
    case 'soldierUltimateBeam':for(const e of a.soldiers)e.deadTime+=dt;if(a.time>=CAT_ULTIMATE_BEAM_DURATION)shipAdvance(s,'soldierEnd');break;
    case 'soldierEnd':for(const e of a.soldiers)e.deadTime+=dt;if(a.time>=1){a.x=480;a.y=SHIP.floor;a.face=1;a.catX=425;a.walk=0;shipAdvance(s,'soldierExit');}break;
    case 'soldierExit':{
      const move=(s.keys.r?1:0)-(s.keys.l?1:0);
      a.x=Math.max(55,Math.min(875,a.x+move*175*dt));
      if(move){a.face=move;a.walk+=dt*9;}
      a.catX=approach(a.catX,a.x-a.face*55,190*dt);a.catY=approach(a.catY,SHIP.floor,190*dt);
      break;
    }
    case 'trailWalk':if(s.keys.j&&a.trailProgress<1){a.trailProgress=Math.min(1,a.trailProgress+dt*.12);a.walk+=dt*9;}if(a.trailProgress>=1){a.baseProgress=0;a.walk=0;a.face=1;a.x=145;a.y=SHIP.floor;shipAdvance(s,'swordIntro');}break;
    case 'trailEnd':break;
    case 'swordIntro':case 'swordReady':{const move=(s.keys.r?1:0)-(s.keys.l?1:0);a.x=Math.max(90,Math.min(590,a.x+move*175*dt));a.y=SHIP.floor;if(move){a.face=move;a.walk+=dt*9;}if(a.x>=590)shipAdvance(s,'swordReady');else if(a.stage==='swordReady')shipAdvance(s,'swordIntro');break;}
    case 'swordPickup':a.y=SHIP.floor;if(a.time>=2.5)beginAgentEncounter(s);break;
    case 'swordEquipped':{
        a.y=SHIP.floor;a.fireCd=Math.max(0,a.fireCd-dt);
        const move=(s.keys.r?1:0)-(s.keys.l?1:0);
        if(move){a.x=Math.max(90,Math.min(875,a.x+move*175*dt));a.face=move;a.walk+=dt*9;}
        if(move>0&&a.x>=875){
          a.baseProgress=0;a.walk=0;a.face=1;shipAdvance(s,'baseFade');
          break;
        }
        if(s.fire&&!a.swordAttackHeld&&a.fireCd<=0&&a.swordSwingRemaining<=0){
          a.swordAttackHeld=true;a.fireCd=.55;beginSwordSwing(s);
        }
        if(!s.fire)a.swordAttackHeld=false;
        break;
      }
case 'agentUltimate':{
      a.bolts=[];a.shots=[];a.roll=0;a.shake=.30+.17*Math.abs(Math.sin(a.time*19));
      if(a.time>=AGENT_ULTIMATE_SEQUENCE_DURATION)releaseAgentUltimate(s);break;
    }
    case 'agentUltimateBlast':{
      a.bolts=[];a.shots=[];a.shake=1.12+.34*Math.abs(Math.sin(a.time*17))+.18*Math.max(0,Math.sin(a.time*39));
      if(a.time>=AGENT_ULTIMATE_BLAST_DURATION)shipAdvance(s,'agentEnd');break;
    }
    case 'agentEntrance':if(a.time>=AGENT_WARNING_DURATION)shipAdvance(s,'agentFight');break;
    case 'agentFight':{
      const move=(s.keys.r?1:0)-(s.keys.l?1:0),rollKey=Boolean(s.keys['roll']),jumpKey=Boolean(s.keys.j);
      if(jumpKey&&!a.jumpHeld&&a.y>=SHIP.floor-.01){a.vy=-560;shipSound(s,'jump');}a.jumpHeld=jumpKey;
      if(a.vy!==0||a.y<SHIP.floor){a.vy+=1500*dt;a.y=Math.min(SHIP.floor,a.y+a.vy*dt);if(a.y>=SHIP.floor){a.y=SHIP.floor;a.vy=0;}}
      if(rollKey&&!a.rollHeld&&a.rollCd===0&&a.y===SHIP.floor){a.roll=SHIP.rollTime;a.rollCd=SHIP.rollTime+SHIP.rollCooldown;a.rollFace=move||a.face;shipSound(s,'roll');}a.rollHeld=rollKey;
      if(a.roll>0){a.roll=Math.max(0,a.roll-dt);a.x=Math.max(90,Math.min(875,a.x+a.rollFace*420*dt));a.face=a.rollFace;}
      else{const swingMoveFactor=a.swordSwingRemaining>0?.72:1;a.x=Math.max(90,Math.min(875,a.x+move*205*dt*swingMoveFactor));if(move){a.face=move;a.walk+=dt*10;}}
      a.catX=approach(a.catX,a.x-a.face*55,190*dt);a.catY=approach(a.catY,SHIP.floor,190*dt);
      const patrols=[
        {center:180,radius:26,rate:.78,speed:96},
        {center:400,radius:38,rate:.66,speed:118},
        {center:740,radius:35,rate:.82,speed:104},
        {center:920,radius:24,rate:.72,speed:92}
      ] as const;
      for(const e of a.agents){
        if(e.hp<=0){e.state='guard';continue;}
        // Dos agentes patrullan el sector izquierdo y dos el derecho.
        // Sus recorridos dependen del tiempo, no de la posición ni de las teclas del jugador.
        const patrol=patrols[e.id]??{center:e.x,radius:0,rate:0,speed:0};
        e.face=(a.x>e.x?1:-1);
        const previousX=e.x;
        if(Math.abs(e.knockbackX??0)>1){
          e.x=Math.max(65,Math.min(925,e.x+(e.knockbackX??0)*dt));
          e.knockbackX=(e.knockbackX??0)*Math.max(0,1-dt*10);
          if(Math.abs(e.knockbackX??0)<6)e.knockbackX=0;
        }else{
          const targetX=patrol.center+Math.sin(s.t*patrol.rate+e.id*1.41)*patrol.radius;
          e.x=approach(e.x,targetX,patrol.speed*dt);
        }
        if((e.stagger??0)>0){e.state='hit';continue;}
        const moving=Math.abs(e.x-previousX)>.5;
        // Solo giran para apuntar; nunca persiguen ni copian el movimiento del protagonista.
        if(moving){e.walk+=dt*(e.kind==='regular'?10:8);e.state=e.hurt>0?'hit':'advance';}
        else e.state=e.hurt>0?'hit':e.firePose>0?'aim':'guard';
        e.cd-=dt;
        if(e.cd<=0){
          const isBehind=(e.x-a.x)*a.face<0;
          const muzzleX=e.x+e.face*28,dx=a.x-muzzleX,dy=(a.y-44)-(e.y-52),length=Math.hypot(dx,dy)||1;
          const projectileSpeed=e.kind==='regular'?500:455;
          a.bolts.push({x:muzzleX,y:e.y-52,vx:dx/length*projectileSpeed,vy:dy/length*projectileSpeed,life:3.5,kind:'rifle'});
          const interval=e.kind==='regular'?1.1:1.35;
          e.cd=(isBehind?interval*.82:interval)+(e.id%2)*.16;e.firePose=.32;e.state='aim';shipSound(s,'agentShot');
        }
      }
      a.fireCd-=dt;
      if(s.fire&&!a.swordAttackHeld&&a.fireCd<=0&&a.roll===0&&a.swordSwingRemaining<=0){
        a.swordAttackHeld=true;a.fireCd=.55;beginSwordSwing(s);
      }
      if(!s.fire)a.swordAttackHeld=false;
      for(const b of a.shots){
        if(b.kind==='special'&&b.specialTarget==='agent'){
          if((b.delay??0)>0){b.x=a.x+a.face*34;b.y=a.y-66;b.delay=Math.max(0,(b.delay??0)-dt);continue;}
          let target=b.targetIndex===undefined?undefined:a.agents[b.targetIndex];
          if(!target||target.hp<=0){let index=-1,best=Infinity;for(let i=0;i<a.agents.length;i++){const e=a.agents[i];if(e&&e.hp>0){const distance=Math.hypot(e.x-b.x,(e.y-52)-b.y);if(distance<best){best=distance;index=i;target=e;}}}b.targetIndex=index;}
          if(!target||target.hp<=0){b.life=0;continue;}
          const dx=target.x-b.x,dy=(target.y-52)-b.y,length=Math.hypot(dx,dy)||1;b.vx=dx/length*SPECIAL_PROJECTILE_SPEED;b.vy=dy/length*SPECIAL_PROJECTILE_SPEED;
          if(length<42+SPECIAL_PROJECTILE_SPEED*dt){b.life=0;const result=damageAgent(s,target,42,.45,Math.sign(b.vx)||a.face,2);if(result!=='blocked')spawnSpecialImpact(s,target.x,target.y-52,1.1);}
          else{b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;}
          continue;
        }
        b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;
      }
      for(const b of a.bolts){b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;if(b.life>0&&Math.abs(b.x-a.x)<24&&Math.abs(b.y-(a.y-46))<34){b.life=0;shipHit(s,16*SOLDIER_DAMAGE_FACTOR*AGENT_DAMAGE_FACTOR);}}
      a.shots=a.shots.filter(b=>b.life>0);a.bolts=a.bolts.filter(b=>b.life>0);a.flash=Math.max(0,a.flash-dt);
      if(a.hp===0)return 'lose';
      if(a.agents.every(e=>e.hp<=0)){a.bolts=[];a.shots=[];shipAdvance(s,'agentEnd');}
      break;
    }
case 'swordAttack':a.y=SHIP.floor;if(a.time>=SWORD_PRIMARY_DURATION)shipAdvance(s,a.agentCombatActive?(a.agents.every(e=>e.hp<=0)?'agentEnd':'agentFight'):'swordEquipped');break;
case 'agentEnd':a.bolts=[];a.shots=[];if(a.time>=1){a.agentCombatActive=false;a.agentWarning=0;a.y=SHIP.floor;a.face=1;a.walk=0;shipAdvance(s,'swordEquipped');}break;
    case 'baseFade':a.walk+=dt*8;if(a.time>=1.6)shipAdvance(s,'baseApproach');break;
    case 'baseApproach':a.baseProgress=Math.min(1,a.baseProgress+dt/7.5);a.walk+=dt*9;if(a.baseProgress>=1)shipAdvance(s,'baseEnd');break;
    case 'baseEnd':break;
  }
  // Actualizar y retirar las partículas también durante las escenas de la nave.
  for(const f of s.fx){
    if(f.vx!==undefined||f.vy!==undefined){
      f.x+=(f.vx??0)*dt;f.y+=(f.vy??0)*dt;
      f.vx=(f.vx??0)*Math.max(0,1-dt*2.4);
      f.vy=(f.vy??0)+190*dt;
    }
  }
  s.fx=s.fx.filter(f=>(f.life-=dt)>0);
  return null;
}
export function interactIntro(s: S) {
  if (!introAction(s)) return;
  s.intro.stage = s.intro.stage === 'beer' ? 'drinking' : s.intro.stage === 'offer' ? 'smoking' : 'depart';
  s.intro.time = 0;
}
function updateIntro(s: S, dt: number) {
  const a = s.intro; a.time += dt;
  if (s.keys.e && !a.eHeld) interactIntro(s);
  a.eHeld = Boolean(s.keys.e);
  s.fire = false;
  const advance = (stage: typeof a.stage) => { a.stage = stage; a.time = 0; };
  switch (a.stage) {
    case 'opening': if (a.time >= 1.6) advance('beer'); break;
    case 'drinking': if (a.time >= 1.5) { a.drinks++; advance(a.drinks === 2 ? 'approach' : 'beer'); } break;
    case 'approach': a.npcX = approach(a.npcX, s.p.x + 95, 95 * dt); if (a.time >= 3.1) advance('offer'); break;
    case 'smoking': if (a.time >= 4.8) advance('warning'); break;
    case 'warning': if (a.time >= 3) advance('rising'); break;
    case 'rising': if (a.time >= 1.2) advance('leave'); break;
    case 'depart':
      s.p.x = approach(s.p.x, 200, 150 * dt); s.p.walk += dt * 10; s.p.face = 1;
      s.cat.x = approach(s.cat.x, s.p.x - 50, 200 * dt); s.cat.walk += dt * 12;
      s.cam += (Math.min(0, s.p.x - W * .4) - s.cam) * Math.min(1, dt * 5);
      if (s.p.x >= 200) { advance('done'); next(s, 'walk'); s.keys = {}; }
      break;
  }
}

export function update(s: S, dt: number): "win" | "lose" | "continue" | null {
  const { p, cat, u, keys } = s;
  s.t += dt; s.pt += dt; s.msgT -= dt;s.specialCd=Math.max(0,s.specialCd-dt);s.specialAnim=Math.max(0,s.specialAnim-dt);
  if(s.phase==='fight'&&s.combatTipsTime>=0){s.combatTipsTime+=dt;if(s.combatTipsTime>=COMBAT_TIP_SEQUENCE_DURATION)s.combatTipsTime=-1;}
  if(s.phase==='spaceship')return updateShip(s,dt);
  if(s.phase==='aftermath'||s.phase==='bedroom')return updateChapter(s,dt);
  if (s.phase === 'awka') { updateIntro(s, dt); return null; }
  const canMove = s.phase === "walk" || s.phase === "fight" || s.phase === "descend";
  if (CINEMATIC.has(s.phase)) return updateCinematic(s, dt);
  if (s.phase === "fight" && canAskHelp(s) && keys.e) { recruit(s); }
  // jugador
  p.rollCd=Math.max(0,p.rollCd-dt);
  const rollKey=Boolean(keys['roll']);
  if(s.phase==='fight'&&rollKey&&!p.rollHeld&&p.rollCd===0&&p.y===GROUND){p.roll=SHIP.rollTime;p.rollCd=SHIP.rollTime+SHIP.rollCooldown;p.rollFace=(keys.r?1:0)-(keys.l?1:0)||p.face;}
  p.rollHeld=rollKey;
  p.crouch = canMove && p.roll===0 && !!keys.c && p.y >= GROUND;
  let vx = 0;
  if (canMove && !p.crouch) vx = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
  if(p.roll>0){vx=p.rollFace;p.roll=Math.max(0,p.roll-dt);}
  if (vx) p.face = vx;
  const speed = p.roll>0?420:s.phase === "fight" ? 260 : 150;
  p.x = Math.max(40, Math.min(WORLD - 40, p.x + vx * speed * dt));
  p.walk = vx ? p.walk + dt * 10 : 0;
  if (canMove && p.roll===0 && keys.j && p.y >= GROUND) p.vy = -560;
  p.vy += 1500 * dt; p.y = Math.min(GROUND, p.y + p.vy * dt); if (p.y >= GROUND) p.vy = 0;
  p.hurt -= dt; p.flash -= dt; u.hit -= dt;u.recoil=Math.max(0,u.recoil-dt);
  s.cam += (Math.max(0, Math.min(WORLD - W, p.x - W * 0.4)) - s.cam) * Math.min(1, dt * 5);

  // gato
  if (!cat.gone && (s.phase === "walk" || s.phase === "descend")) {
    const tx = p.x - p.face * 50;
    const d = tx - cat.x;
    if (Math.abs(d) > 4) { cat.x += Math.sign(d) * Math.min(Math.abs(d), 200 * dt); cat.walk += dt * 12; }
  }

  switch (s.phase) {
    case "walk":
      if (s.pt > 3.5 || p.x > 520) { s.phase = "descend"; s.pt = 0; u.vis = true; u.x = cat.x + 300; u.y = -60; say(s, "¿Qué es esa luz en el cielo…?"); }
      break;
    case "descend":
      u.x += (cat.x - u.x) * dt * 2; u.y += (240 - u.y) * dt * 1.8;
      if (s.pt > 2.2) { s.phase = "beam"; s.pt = 0; }
      break;
    case "beam":
      u.x += (cat.x - u.x) * dt * 3;
      if (s.pt > 0.6) cat.y = GROUND - (GROUND - u.y - 20) * Math.min(1, (s.pt - 0.6) / 1.6);
      if (s.pt > 2.3) { cat.gone = true; s.phase = "rise"; s.pt = 0; }
      break;
    case "rise":
      u.y += (110 - u.y) * dt * 2; u.x += 160 * dt;
      if (s.pt > 0.4 && s.msgT <= 0) say(s, "¡NOOO! ¡SE LLEVARON A MI GATO!", 2.2);
      if (s.pt > 2.4) { s.phase = "draw"; s.pt = 0; say(s, "Devolveme el gato lcdtm >:(", 2.2); }
      break;
    case "draw":
      p.armed = Math.min(1, s.pt / 1.2);
      if (s.pt > 2.2) { s.phase = "fight"; s.pt = 0; s.combatTipsTime = 0; u.tx = p.x + 200; say(s, "RECUPERÁ A TU GATO", 1.6); }
      break;
    case "fight": {
      // El OVNI patrulla con intención y alterna aceleraciones bruscas con cambios de flanco.
      syncUfoPhase(s);
      u.moveCd=Math.max(0,u.moveCd-dt);u.dash=Math.max(0,u.dash-dt);
      if(u.moveCd<=0||Math.abs(u.x-u.tx)<24){
        const side=Math.random()<.5?-1:1;
        const range=(u.phase===1?250:310)+Math.random()*(u.phase===3?280:220);
        u.tx=Math.max(100,Math.min(WORLD-100,p.x+side*range));
        const dashChance=u.phase===1?.38:.62;
        u.dash=Math.random()<dashChance?.30+Math.random()*.24:0;
        u.dashDir=Math.sign(u.tx-u.x)||side;
        u.moveCd=(u.phase===1?1.05:.72)+Math.random()*.42;
      }
      const cruise=(205+(100-u.hp)*1.15)*(1+(u.phase-1)*.10)*DIFFICULTY.movement;
      const speed=cruise*(u.dash>0?2.05:1);
      u.x+=Math.sign(u.tx-u.x)*Math.min(Math.abs(u.tx-u.x),speed*dt);
      u.y=118+Math.sin(s.t*2.7)*28+Math.sin(s.t*6.2)*(u.dash>0?14:5);
      if(u.attack==='idle'){
        u.cd-=dt;
        if(u.cd<=0){
          const targets=[p,...s.allies.filter(a=>s.recruited&&a.hp>0)],target=targets[Math.floor(Math.random()*targets.length)]??p,index=u.patternIndex;
          const pattern:UfoAttack=u.phase===1?'aimed':u.phase===2?(index%3===0?'heavy':index%2===0?'burst':'aimed'):(index%4===0?'heavy':index%4===1?'orbital':index%4===2?'burst':'aimed');
          u.attack=pattern;u.patternIndex++;
          u.windupDuration=pattern==='heavy'?(u.phase===2?.82:.72):u.phase===1?.70:u.phase===2?.50:.38;u.windup=u.windupDuration;
          const direction=target===p?Number(Boolean(keys.r))-Number(Boolean(keys.l)):0;
          const lead=target===p?(u.phase===1?28:u.phase===2?72:106):0;
          const jitter=(Math.random()-.5)*(u.phase===1?18:32);
          u.attackX=Math.max(60,Math.min(WORLD-60,target.x+direction*lead+jitter));u.attackY=Math.max(70,target.y-30);
        }
      }else{
        u.windup=Math.max(0,u.windup-dt);
        if(u.windup<=0){
          const sx=u.x,sy=u.y+16,dx=u.attackX-sx,dy=u.attackY-sy,angle=Math.atan2(dy,dx);
          if(u.attack==='heavy')s.lasers.push({x:u.attackX,y:sy,vx:0,vy:520+(u.phase-1)*70,life:1.9,kind:'ufoHeavy'});
          else if(u.attack==='orbital')s.lasers.push({x:u.attackX,y:-24,vx:0,vy:550+(u.phase-1)*65,life:1.35,kind:'ufoOrbital'});
          else{
            const count=u.attack==='burst'?(u.phase===3?5:3):1,spread=u.phase===3?.22:.17,speed=390+(u.phase-1)*62;
            for(let i=0;i<count;i++){
              const offset=(i-(count-1)/2)*spread,shotAngle=angle+offset;
              s.lasers.push({x:sx,y:sy,vx:Math.cos(shotAngle)*speed,vy:Math.sin(shotAngle)*speed,life:4,...(count>1?{kind:'ufoBurst' as const}:{})});
            }
          }
          u.attack='idle';u.windupDuration=0;u.cd=shotInterval(u.hp)*(u.phase===1?1.3:u.phase===2?.90:.72);
        }
      }
      if (s.recruited) for (const [i, a] of s.allies.entries()) {
        if (a.hp <= 0) continue;
        const targetX = p.x - 65 - i * 55;
        const step = Math.sign(targetX - a.x) * Math.min(Math.abs(targetX - a.x), 230 * dt);
        a.x += step; a.walk += Math.abs(step) * 0.05; a.hurt -= dt; a.cd -= dt;
        if (a.cd <= 0) {
          const dx = u.x - a.x, dy = u.y - (GROUND - 45), duration = Math.max(0.4, Math.hypot(dx,dy) / 510);
          s.shots.push({ x: a.x, y: GROUND - 45, vx: dx / duration, vy: dy / duration - 180 * duration, life: duration + 0.3, kind: "stone" });
          a.cd = 0.95 + i * 0.15;
        }
      }
      // disparo jugador
      s.fireCd -= dt;
      if (s.fire && p.roll===0 && s.fireCd <= 0) {
        const gx = p.x + p.face * 22, gy = p.y - (p.crouch ? 30 : 46);
        const dx = u.x - gx, dy = u.y - gy, L = Math.hypot(dx, dy);
        s.shots.push({ x: gx, y: gy, vx: (dx / L) * 760, vy: (dy / L) * 760, life: 1.5, kind: 'rifle' });
        p.face = dx >= 0 ? 1 : -1; p.flash = 0.08; s.fireCd = 0.22;
      }
      break;
    }
    case "boom":
      if (s.pt > 1.6) { s.phase = "over"; return "win"; }
      break;
  }

  for (const b of s.shots) {
    if(b.kind==='special'&&b.specialTarget==='ufo'){
      if((b.delay??0)>0){b.x=p.x+p.face*28;b.y=p.y-50;b.delay=Math.max(0,(b.delay??0)-dt);continue;}
      const dx=u.x-b.x,dy=u.y-b.y,L=Math.hypot(dx,dy)||1;b.vx=dx/L*SPECIAL_PROJECTILE_SPEED;b.vy=dy/L*SPECIAL_PROJECTILE_SPEED;
      if(s.phase==='fight'&&L<48+SPECIAL_PROJECTILE_SPEED*dt){b.life=0;hitUfo(s,SPECIAL_ATTACK_UFO_DAMAGE,b.x,b.y);}
      else{b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;}
      continue;
    }
    if (b.kind === "stone") b.vy += 360 * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (s.phase === "fight" && Math.abs(b.x - u.x) < 55 && Math.abs(b.y - u.y) < 22) {b.life=0;hitUfo(s,projectileDamage(b),b.x,b.y);}
  }
  for (const l of s.lasers) {
    for (const a of s.allies) if (s.recruited && a.hp > 0 && a.hurt <= 0 && l.life > 0 && Math.abs(l.x - a.x) < 16 && l.y > GROUND - 65 && l.y < GROUND) { a.hp = Math.max(0, a.hp - 12); a.hurt = 0.65; l.life = 0; }
    if(l.kind==='ufoOrbital')l.vy+=260*dt;
    if(l.kind==='ufoHeavy')l.vy+=180*dt;
    l.x += l.vx * dt; l.y += l.vy * dt; l.life -= dt;
    const top = p.y - (p.crouch ? 36 : 62);
    if(l.life>0&&l.x>p.x-18&&l.x<p.x+18&&l.y>top&&l.y<p.y&&p.hurt<=0&&p.roll===0){
      const damage=l.kind==='ufoHeavy'?Math.round(UFO_PLAYER_DAMAGE*1.35):UFO_PLAYER_DAMAGE;
      l.life=0;p.hp=Math.max(0,p.hp-damage);p.hurt=.68;s.fx.push({x:l.x,y:l.y,life:.42,c:l.kind==='ufoHeavy'?'energy':'laser',shape:'ring',size:l.kind==='ufoHeavy'?24:9,maxLife:.42});
      if(p.hp<=0){p.hp=0;return "lose";}
    }
    if(l.life>0&&l.y>=GROUND){
      l.life=0;
      if(l.kind==='ufoHeavy'){
        s.fx.push({x:l.x,y:GROUND-5,life:.78,c:'energy',shape:'ring',size:100,maxLife:.78});
        for(let i=0;i<18;i++){const angle=i*Math.PI*2/18,speed=70+(i%5)*16;s.fx.push({x:l.x,y:GROUND-5,life:.42+(i%4)*.08,c:i%3===0?'gold':'energy',shape:'spark',size:3+(i%3),vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-50});}
        if(Math.abs(p.x-l.x)<104&&p.y>=GROUND-8&&p.hurt<=0&&p.roll===0){
          p.hp=Math.max(0,p.hp-Math.round(UFO_PLAYER_DAMAGE*.82));p.hurt=.72;
          if(p.hp<=0){p.hp=0;return "lose";}
        }
        if(s.recruited)for(const a of s.allies){if(a.hp>0&&Math.abs(a.x-l.x)<78&&a.hurt<=0){a.hp=Math.max(0,a.hp-15);a.hurt=.6;}}
      }else s.fx.push({x:l.x,y:GROUND,life:.3,c:'laser',shape:'dust',size:5,maxLife:.3});
    }
  }
  if (s.phase === "crash") s.shots = [];
  s.shots = s.shots.filter((b) => b.life > 0);
  s.lasers = s.lasers.filter((b) => b.life > 0);
  for(const f of s.fx){if(f.vx!==undefined||f.vy!==undefined){f.x+=(f.vx??0)*dt;f.y+=(f.vy??0)*dt;f.vx=(f.vx??0)*Math.max(0,1-dt*2.4);f.vy=(f.vy??0)+150*dt;}}
  s.fx = s.fx.filter((f) => (f.life -= dt) > 0);
  return null;
}

