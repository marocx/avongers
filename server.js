const express=require('express'),http=require('http'),crypto=require('crypto'),fs=require('fs'),path=require('path');
const {Server}=require('socket.io');
const app=express(),srv=http.createServer(app),io=new Server(srv);
app.set('trust proxy',1); // dietro il proxy di Render l'IP reale è quello del client
app.use(express.json());
app.use(express.static(path.join(__dirname,'public')));

// ---------- account (file JSON, password hashata con scrypt) ----------
const DIR=process.env.DATA_DIR||path.join(__dirname,'data');
try{fs.mkdirSync(DIR,{recursive:true});}catch(e){console.warn('DATA_DIR non creabile:',e.message);}
const UF=path.join(DIR,'users.json');
let users={};
try{users=fs.existsSync(UF)?JSON.parse(fs.readFileSync(UF,'utf8')):{};}catch(e){console.warn('users.json non leggibile, parto vuoto:',e.message);}
const saveUsers=()=>{try{const tmp=UF+'.tmp';fs.writeFileSync(tmp,JSON.stringify(users));fs.renameSync(tmp,UF);}catch(e){console.warn('Salvataggio account fallito:',e.message);}};
const tokens=new Map();
const hashPw=(p,s)=>crypto.scryptSync(p,s,32).toString('hex');
const issue=(n,res)=>{const t=crypto.randomUUID();tokens.set(t,n);res.json({token:t,name:n});};
const form=f=>(req,res)=>{
  const name=String((req.body||{}).name||'').trim(),pass=String((req.body||{}).pass||'');
  if(!name||name.length>16||pass.length<4)return res.json({error:'bad'});
  f(name,pass,res);
};
app.post('/api/register',form((n,p,res)=>{
  if(users[n])return res.json({error:'taken'});
  const s=crypto.randomBytes(8).toString('hex');
  users[n]={s,h:hashPw(p,s),dna:0,rep:0};saveUsers();issue(n,res);
}));
app.post('/api/login',form((n,p,res)=>{
  const u=users[n];
  if(!u||hashPw(p,u.s)!==u.h)return res.json({error:'login'});
  issue(n,res);
}));

// ---------- mondo ----------
const W=64,HT=44,T=32,NEED={1:0,2:5,3:15};
const hp=new Float32Array(W*HT);
const dirty=new Set();
const isRoad=(x,y)=>x%12<2||y%10<2;
for(let y=0;y<HT;y++)for(let x=0;x<W;x++)if(!isRoad(x,y)&&Math.random()<.85)hp[y*W+x]=60;

// ---------- utilità ----------
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist=(a,b,c,d)=>Math.hypot(a-c,b-d);
const nang=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a;};
const sgn=v=>clamp(+v||0,-1,1);
const segD=(px,py,ax,ay,bx,by)=>{const dx=bx-ax,dy=by-ay;const t=clamp(((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy),0,1);return dist(px,py,ax+dx*t,ay+dy*t);};
const tileAt=(x,y)=>(x<0||y<0||x>=W*T||y>=HT*T)?-1:Math.floor(y/T)*W+Math.floor(x/T);
const solidAt=(x,y,fly)=>{const i=tileAt(x,y);return i<0||(!fly&&hp[i]>0);};
const rnd=n=>Math.floor(Math.random()*n);
const freeSpot=()=>{for(;;){const x=32+rnd(W*T-64),y=32+rnd(HT*T-64);if(!solidAt(x,y,false))return{x,y};}};
const push=(t,a,f)=>{t.kx=(t.kx||0)+Math.cos(a)*f;t.ky=(t.ky||0)+Math.sin(a)*f;};
const decay=(e,dt)=>{const k=Math.exp(-6*dt);e.kx=(e.kx||0)*k;e.ky=(e.ky||0)*k;};
const moveEnt=(e,mx,my,fly)=>{
  const R=7,bl=(x,y)=>[[-R,-R],[R,-R],[-R,R],[R,R]].some(([ox,oy])=>solidAt(x+ox,y+oy,fly));
  if(!bl(e.x+mx,e.y))e.x+=mx;
  if(!bl(e.x,e.y+my))e.y+=my;
};
const say=(e,code)=>{e.say=code;e.sayT=2.5;};

// ---------- entità ----------
const STATS={tech:{hp:100},muscle:{hp:160},spider:{hp:120}};
const COST={tech:[20,6],muscle:[25,8,40],spider:[15,20,30]};
const CD={tech:[1.5,.4],muscle:[2,.6,4],spider:[2,1.2,6]};
const players=new Map(),projs=[],fxs=[],peds=[];
let uid=1;
const COLS=['#ef9a9a','#90caf9','#a5d6a7','#ffe082','#ce93d8'];
const mkPed=crim=>{const s=freeSpot();return{id:uid++,x:s.x,y:s.y,a:0,t:0,sayT:0,say:'',crim,hp:30,kx:0,ky:0,col:crim?'#b71c1c':COLS[rnd(5)]};};
for(let i=0;i<45;i++)peds.push(mkPed(i<5));

function bldHit(cx,cy,r,dmg,by){
  let n=0;
  for(let y=Math.max(0,Math.floor((cy-r)/T));y<=Math.min(HT-1,Math.floor((cy+r)/T));y++)
    for(let x=Math.max(0,Math.floor((cx-r)/T));x<=Math.min(W-1,Math.floor((cx+r)/T));x++){
      const i=y*W+x;
      if(hp[i]<=0||dist(cx,cy,x*T+16,y*T+16)>r+16)continue;
      hp[i]=Math.max(0,hp[i]-dmg);dirty.add(i);if(hp[i]===0)n++;
    }
  if(n&&by&&by.hero!==undefined)by.rep-=n*.5;
}
function killPed(e,by){
  if(by&&by.hero!==undefined){if(e.crim){by.rep+=3;by.dna+=1;}else{by.rep-=6;by.dna+=1;}}
  fxs.push({t:'ring',x:e.x,y:e.y,r:14});
  for(const o of peds)if(o!==e&&dist(o.x,o.y,e.x,e.y)<140)say(o,'fear');
  Object.assign(e,mkPed(e.crim),{id:e.id});
}
function hitOne(t,dmg,by,o){
  if(t.hero!==undefined){
    if(t.dead)return;
    t.hp-=dmg;
    if(o.stun)t.stun=Math.max(t.stun,o.stun);
    if(o.root)t.root=Math.max(t.root,o.root);
    if(t.hp<=0){t.hp=0;t.dead=3;if(by){by.dna+=4;by.rep-=3;}}
  }else{t.hp-=dmg;if(t.hp<=0)killPed(t,by);}
}
function hitArea(cx,cy,r,o){
  if(o.bld)bldHit(cx,cy,r,o.bld,o.by);
  for(const t of [...players.values(),...peds]){
    if(t===o.by||(t.hero!==undefined&&t.dead))continue;
    const d=dist(cx,cy,t.x,t.y);if(d>r)continue;
    if(o.dmg||o.stun||o.root)hitOne(t,o.dmg||0,o.by,o);
    if(o.knock)push(t,Math.atan2(t.y-cy,t.x-cx),o.knock*(1-d/r)+60);
  }
}
function beam(p,a,len,dmg,bld,o={}){
  const ca=Math.cos(a),sa=Math.sin(a),ex=p.x+ca*len,ey=p.y+sa*len;
  if(bld)for(let s=8;s<len;s+=16){const i=tileAt(p.x+ca*s,p.y+sa*s);if(i>=0&&hp[i]>0){hp[i]=Math.max(0,hp[i]-bld);dirty.add(i);}}
  for(const t of [...players.values(),...peds]){
    if(t===p||(t.hero!==undefined&&t.dead))continue;
    if(segD(t.x,t.y,p.x,p.y,ex,ey)<14)hitOne(t,dmg,p,o);
  }
  if(o.fx!==false)fxs.push({t:'beam',x:p.x,y:p.y,a,len,c:o.c||'#fff'});
}

// ---------- poteri ----------
function cast(p,k){
  if(![1,2,3].includes(k)||p.dead||p.stun>0||p.dna<NEED[k])return;
  if(p.hero==='tech'&&k===3)return;
  const c=COST[p.hero][k-1];
  if(p.cd[k]>0||p.en<c)return;
  p.en-=c;p.cd[k]=CD[p.hero][k-1];
  const a=Math.atan2(p.ay-p.y,p.ax-p.x);
  switch(p.hero+k){
    case'tech1':projs.push({t:'missile',x:p.x,y:p.y,a,sp:300,life:3,by:p});break;
    case'tech2':beam(p,a,500,22,6,{c:'#ff5252'});break;
    case'muscle1':hitArea(p.x,p.y,90,{dmg:25,stun:1.5,bld:40,by:p});fxs.push({t:'ring',x:p.x,y:p.y,r:90});break;
    case'muscle2':beam(p,a,220,12,0,{stun:.4,c:'#8bc34a'});break;
    case'muscle3':hitArea(p.x,p.y,170,{dmg:10,knock:350,by:p});fxs.push({t:'ring',x:p.x,y:p.y,r:170});break;
    case'spider1':projs.push({t:'web',x:p.x,y:p.y,a,sp:420,life:1,by:p});break;
    case'spider2':p.dashT=.18;p.dashV={x:Math.cos(a)*700,y:Math.sin(a)*700};p.dashHit=true;break;
    case'spider3':hitArea(p.x,p.y,150,{root:3,by:p});fxs.push({t:'ring',x:p.x,y:p.y,r:150});break;
  }
}
function jump(p){
  if(p.hero!=='muscle'||p.dead||p.stun>0||p.en<10||p.dashT>0)return;
  p.en-=10;
  let x=p.dx,y=p.dy;if(!x&&!y){x=p.ax-p.x;y=p.ay-p.y;}
  const l=Math.hypot(x,y)||1;
  p.dashT=.2;p.dashV={x:x/l*700,y:y/l*700};p.dashHit=false;
}
function arrest(p){
  if(p.dead||p.stun>0||p.cd.a>0)return;
  let best=null,bd=90;
  for(const t of [...peds,...players.values()]){
    if(t===p)continue;
    if(t.hero===undefined?!t.crim:(t.dead||t.rep>-20))continue;
    const d=dist(p.x,p.y,t.x,t.y);if(d<bd){bd=d;best=t;}
  }
  if(!best)return;
  p.cd.a=1;
  const bx=best.x,by=best.y;
  if(best.hero===undefined)Object.assign(best,mkPed(false),{id:best.id});
  else{best.dead=6;best.rep+=2;}
  p.rep+=8;p.dna+=3;
  if(p.rep>=0)for(const e of peds)if(dist(e.x,e.y,p.x,p.y)<160)say(e,'cheer');
  fxs.push({t:'ring',x:bx,y:by,r:30});
}

// ---------- aggiornamenti ----------
function updPlayer(p,dt){
  if(p.dead){
    p.dead=Math.max(0,p.dead-dt);
    if(!p.dead){const s=freeSpot();Object.assign(p,{x:s.x,y:s.y,hp:STATS[p.hero].hp,en:100,stun:0,fly:false,kx:0,ky:0});}
    return;
  }
  for(const k in p.cd)p.cd[k]=Math.max(0,p.cd[k]-dt);
  p.stun=Math.max(0,p.stun-dt);p.root=Math.max(0,p.root-dt);
  let mx=0,my=0;
  if(p.dashT>0){p.dashT-=dt;mx=p.dashV.x*dt;my=p.dashV.y*dt;if(p.dashHit)hitArea(p.x,p.y,36,{dmg:6,stun:.6,by:p});}
  else if(p.stun<=0&&p.root<=0){const sp=p.fly?220:p.hero==='muscle'?150:130;mx=p.dx*sp*dt;my=p.dy*sp*dt;}
  mx+=(p.kx||0)*dt;my+=(p.ky||0)*dt;decay(p,dt);
  moveEnt(p,mx,my,p.fly);
  p.beaming=p.hero==='tech'&&p.hold&&p.dna>=15&&p.en>0&&p.stun<=0;
  if(p.beaming){
    p.en-=18*dt;
    const tg=Math.atan2(p.ay-p.y,p.ax-p.x);
    p.beamA+=clamp(nang(tg-p.beamA),-1.2*dt,1.2*dt);
    beam(p,p.beamA,600,60*dt,2,{fx:false,c:'#ffeb3b'});
  }
  if(p.fly){p.en-=6*dt;if(p.en<=0){p.en=0;p.fly=false;}}
  else if(!p.beaming)p.en=Math.min(100,p.en+10*dt);
}
function updPed(e,dt){
  e.t-=dt;e.sayT-=dt;if(e.sayT<=0)e.say='';
  let near=null,nd=1e9;
  for(const p of players.values()){if(p.dead)continue;const d=dist(e.x,e.y,p.x,p.y);if(d<nd){nd=d;near=p;}}
  let vx=0,vy=0,sp=50;
  if(e.t<=0){e.a=Math.random()*6.28;e.t=2+Math.random()*3;}
  vx=Math.cos(e.a);vy=Math.sin(e.a);
  if(near&&nd<200&&near.rep<=-30){
    const a=Math.atan2(e.y-near.y,e.x-near.x);vx=Math.cos(a);vy=Math.sin(a);sp=140;
    if(nd<160&&e.sayT<=0)say(e,near.rep<=-50?'fear':'worried');
  }else if(near&&nd<240&&near.rep>=50){
    if(nd>50){const a=Math.atan2(near.y-e.y,near.x-e.x);vx=Math.cos(a);vy=Math.sin(a);sp=60;}else{vx=0;vy=0;}
    if(e.sayT<=0&&Math.random()<.03)say(e,'fan');
  }else if(near&&nd<120&&near.rep>=10&&e.sayT<=0&&Math.random()<.03)say(e,'newbie');
  if(e.crim)for(const o of peds)if(o!==e&&!o.crim&&dist(o.x,o.y,e.x,e.y)<30){o.hp-=10*dt;if(o.hp<=0)killPed(o,null);break;}
  moveEnt(e,(vx*sp+(e.kx||0))*dt,(vy*sp+(e.ky||0))*dt,false);
  decay(e,dt);
}

// ---------- connessioni ----------
io.use((s,next)=>{const n=tokens.get(s.handshake.auth&&s.handshake.auth.token);if(!n)return next(new Error('auth'));s.uname=n;next();});
const savePlayer=p=>{if(users[p.name]){users[p.name].rep=p.rep;users[p.name].dna=p.dna;}};
io.on('connection',s=>{
  const u=users[s.uname],sp=freeSpot();
  const p={id:s.id,name:s.uname,hero:'tech',x:sp.x,y:sp.y,hp:STATS.tech.hp,en:100,rep:u.rep,dna:u.dna,
    cd:{1:0,2:0,3:0,a:0},dead:0,fly:false,stun:0,root:0,kx:0,ky:0,dx:0,dy:0,ax:0,ay:0,hold:false,
    beamA:0,beaming:false,dashT:0,dashV:{x:0,y:0},dashHit:false};
  players.set(s.id,p);
  s.emit('init',{W,HT,T,tiles:Array.from(hp)});
  s.on('in',i=>{if(!i)return;p.dx=sgn(i.dx);p.dy=sgn(i.dy);p.ax=+i.ax||0;p.ay=+i.ay||0;p.hold=!!i.hold;});
  s.on('cast',k=>cast(p,+k));
  s.on('jump',()=>jump(p));
  s.on('fly',()=>{if(p.hero==='tech'&&p.en>10&&!p.dead)p.fly=!p.fly;});
  s.on('arrest',()=>arrest(p));
  s.on('hero',h=>{if(STATS[h]){p.hero=h;p.hp=STATS[h].hp;p.en=100;p.fly=false;}});
  s.on('disconnect',()=>{savePlayer(p);saveUsers();players.delete(s.id);});
});

// ---------- loop 20 Hz ----------
let saveN=0;
setInterval(()=>{
  const dt=.05;
  for(const p of players.values())updPlayer(p,dt);
  for(const e of peds)updPed(e,dt);
  for(let i=projs.length-1;i>=0;i--){
    const q=projs[i];q.life=(q.life??1)-dt;
    const foes=[...players.values(),...peds].filter(t=>t!==q.by&&!(t.hero!==undefined&&t.dead));
    if(q.t==='missile'){
      let best=null,bd=420;
      for(const t of foes){const d=dist(q.x,q.y,t.x,t.y);if(d<bd){bd=d;best=t;}}
      if(best)q.a+=clamp(nang(Math.atan2(best.y-q.y,best.x-q.x)-q.a),-4*dt,4*dt);
    }
    q.x+=Math.cos(q.a)*q.sp*dt;q.y+=Math.sin(q.a)*q.sp*dt;
    if(q.life<=0||solidAt(q.x,q.y,false)||foes.some(t=>dist(q.x,q.y,t.x,t.y)<16)){
      if(q.t==='missile')hitArea(q.x,q.y,40,{dmg:35,bld:30,by:q.by});
      else{hitArea(q.x,q.y,50,{root:3,by:q.by});fxs.push({t:'ring',x:q.x,y:q.y,r:50});}
      projs.splice(i,1);
    }
  }
  for(const p of players.values())p.rep=clamp(p.rep,-100,100);
  if(++saveN>=100){saveN=0;for(const p of players.values())savePlayer(p);saveUsers();}
  io.emit('st',{
    p:[...players.values()].map(p=>[p.id,p.name,p.hero,Math.round(p.x),Math.round(p.y),Math.round(p.hp),STATS[p.hero].hp,
      Math.round(p.en),Math.round(p.rep),p.dna,p.dead?1:0,p.fly?1:0,p.stun>0?1:0,p.beaming?1:0,+p.beamA.toFixed(2),
      +p.cd[1].toFixed(1),+p.cd[2].toFixed(1),+p.cd[3].toFixed(1)]),
    e:peds.map(e=>[e.id,Math.round(e.x),Math.round(e.y),e.col,e.say,e.crim?1:0]),
    j:projs.map(q=>[Math.round(q.x),Math.round(q.y),q.t]),
    f:fxs.splice(0),
    tl:[...dirty].map(i=>[i,hp[i]])
  });
  dirty.clear();
},50);

const PORT=process.env.PORT||3000;
srv.listen(PORT,'0.0.0.0',()=>console.log('Hero City su porta',PORT));
process.on('SIGTERM',()=>{saveUsers();srv.close(()=>process.exit(0));});
