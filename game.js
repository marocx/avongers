const I={
it:{login:'Accedi',reg:'Registrati',name:'Nome',pass:'Password',e_taken:'Nome già usato',e_login:'Nome o password errati',e_bad:'Dati non validi (password min 4 caratteri)',
  tech:'Tech Man',muscle:'Muscolo Man',spider:'Uomo Ragnatela',rep:'Reputazione',dna:'DNA',lock:'serve DNA',dead:'KO! Torni tra 3 secondi',
  hint:'1/2/3 abilità · Spazio volo/salto · E arresta · click = abilità 1 · M musica · WASD muovi',
  sk:{tech:['Missile','Laser','Unibeam'],muscle:['Slam','Sputo','BigClap'],spider:['Ragnatela','Slancio','Ragnatelate']},
  pl:['Nemico pubblico','Pericoloso','Sospetto','Sconosciuto','Ragazzo nuovo','Simpatico','Eroe','Leggenda'],
  say:{fear:'Aiuto!!',worried:'Stai lontano!',fan:'Un autografo?',newbie:'Ah, sei il ragazzo nuovo!',cheer:'Bravo!!'}},
en:{login:'Login',reg:'Register',name:'Name',pass:'Password',e_taken:'Name already taken',e_login:'Wrong name or password',e_bad:'Invalid data (password min 4 chars)',
  tech:'Tech Man',muscle:'Muscle Man',spider:'Web Man',rep:'Reputation',dna:'DNA',lock:'needs DNA',dead:'Knocked out! Back in 3s',
  hint:'1/2/3 powers · Space fly/jump · E arrest · click = power 1 · M music · WASD move',
  sk:{tech:['Missile','Laser','Unibeam'],muscle:['Slam','Spit','BigClap'],spider:['Web','Lunge','Web spray']},
  pl:['Public enemy','Dangerous','Suspicious','Unknown','New kid','Friendly','Hero','Legend'],
  say:{fear:'Help!!',worried:'Stay away!',fan:'An autograph?',newbie:'Oh, the new kid!',cheer:'Nice work!!'}},
zh:{login:'登录',reg:'注册',name:'用户名',pass:'密码',e_taken:'用户名已存在',e_login:'用户名或密码错误',e_bad:'输入无效（密码至少4位）',
  tech:'科技侠',muscle:'肌肉侠',spider:'蛛网侠',rep:'声望',dna:'DNA',lock:'需要DNA',dead:'倒下了！3秒后复活',
  hint:'1/2/3 技能 · 空格 飞行/跳跃 · E 逮捕 · 点击=技能1 · M 音乐 · WASD 移动',
  sk:{tech:['导弹','激光','单束光'],muscle:['猛击','毒液','大拍击'],spider:['蛛网','突袭','蛛网雨']},
  pl:['公敌','危险','可疑','陌生人','新人','友善','英雄','传奇'],
  say:{fear:'救命！！',worried:'离我远点！',fan:'能签个名吗？',newbie:'啊，你就是新来的那位！',cheer:'干得好！！'}}
};
let LG='it';
const t=k=>I[LG][k]??k;
const $=id=>document.getElementById(id);
const cv=$('c'),c=cv.getContext('2d');
const SKC={tech:['#c62828','#ffd54f'],muscle:['#1e4fa0','#b0bec5'],spider:['#c62828','#1565c0']};
const NEED={1:0,2:5,3:15};
let socket=null,ready=false,W=64,HT=44,T=32,tiles=[],world={p:[],e:[],j:[],f:[],tl:[]},fx=[],
    cam={x:0,y:0},mouse={x:0,y:0},keys={},lastRep=null,lastDead=0,mine=null,tt=null,musicOn=false,mt=null,actx=null;
const repLabel=r=>I[LG].pl[r<=-60?0:r<=-30?1:r<=-10?2:r<10?3:r<20?4:r<50?5:r<80?6:7];

// ---------- UI ----------
function applyLang(){
  $('bl').textContent=t('login');$('br').textContent=t('reg');
  $('nm').placeholder=t('name');$('pw').placeholder=t('pass');
  const cur=$('hs').value||'tech';
  $('hs').innerHTML=['tech','muscle','spider'].map(h=>`<option value="${h}">${t(h)}</option>`).join('');
  $('hs').value=cur;
}
$('lang').onchange=e=>{LG=e.target.value;applyLang();};
$('hs').onchange=()=>{if(socket)socket.emit('hero',$('hs').value);};
applyLang();

async function auth(kind){
  const r=await fetch('/api/'+kind,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({name:$('nm').value,pass:$('pw').value})}).then(r=>r.json());
  if(r.error){$('le').textContent=t('e_'+r.error);return;}
  $('login').style.display='none';music(true);connect(r.token);
}
$('bl').onclick=()=>auth('login');
$('br').onclick=()=>auth('register');

function toast(s){$('toast').textContent=s;clearTimeout(tt);tt=setTimeout(()=>$('toast').textContent='',2000);}
function hud(){
  if(!mine)return;
  const [,name,h,,,hp,mhp,en,rep,dna]=mine;
  $('hud').innerHTML=`<b>${name}</b><br>HP<div class="bar"><i style="width:${hp/mhp*100}%;background:#e53935"></i></div>`+
    `EN<div class="bar"><i style="width:${en}%;background:#42a5f5"></i></div>`+
    `${t('rep')}: ${Math.round(rep)} · ${repLabel(rep)}<div class="bar"><i style="width:${(rep+100)/2}%;background:#ffca28"></i></div>`+
    `${t('dna')}: ${dna}<br><small>${t('hint')}</small>`;
  const sk=I[LG].sk[h];
  $('skills').innerHTML=[1,2,3].map(k=>{
    const lock=dna<NEED[k],cd=mine[14+k];
    return `<div class="sk ${lock?'lock':''}">[${k}]<br>${sk[k-1]}<br>${lock?t('lock')+' '+NEED[k]:cd>0?cd.toFixed(1)+'s':'✓'}</div>`;
  }).join('');
}

// ---------- rete ----------
function connect(token){
  socket=io({auth:{token}});
  socket.on('connect_error',e=>{$('login').style.display='flex';$('le').textContent=e.message;});
  socket.on('init',d=>{W=d.W;HT=d.HT;T=d.T;tiles=d.tiles;ready=true;});
  socket.on('st',s=>{
    for(const [i,h] of s.tl)tiles[i]=h;
    world=s;
    fx.push(...s.f.map(f=>({...f,life:.45})));
    mine=s.p.find(p=>p[0]===socket.id)||null;
    if(mine){
      const rep=mine[8];
      if(lastRep!==null&&Math.abs(rep-lastRep)>=3)toast((rep>lastRep?'+':'')+Math.round(rep-lastRep)+' '+t('rep'));
      lastRep=rep;
      if(mine[10]&&!lastDead)toast(t('dead'));
      lastDead=mine[10];
    }
    hud();
  });
}
function sendInput(){
  if(!socket||!ready)return;
  const dx=((keys.d||keys.arrowright)?1:0)-((keys.a||keys.arrowleft)?1:0);
  const dy=((keys.s||keys.arrowdown)?1:0)-((keys.w||keys.arrowup)?1:0);
  socket.emit('in',{dx,dy,ax:mouse.x+cam.x,ay:mouse.y+cam.y,hold:!!keys['3']});
}
setInterval(sendInput,50);

// ---------- input ----------
addEventListener('keydown',e=>{
  const k=e.key.toLowerCase();
  if(keys[k])return;
  keys[k]=true;
  if(!socket)return;
  if(k==='1'||k==='2'||k==='3')socket.emit('cast',+k);
  else if(k===' '){e.preventDefault();socket.emit(mine&&mine[2]==='tech'?'fly':'jump');}
  else if(k==='e')socket.emit('arrest');
  else if(k==='m')music(!musicOn);
});
addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false;});
cv.addEventListener('mousemove',e=>{mouse.x=e.clientX;mouse.y=e.clientY;});
cv.addEventListener('mousedown',e=>{if(socket&&e.button===0)socket.emit('cast',1);});

// ---------- musica (loop semplice con WebAudio) ----------
function music(on){
  musicOn=on;
  if(!on){clearTimeout(mt);return;}
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const N=[220,262,330,392,330,262,247,262];let i=0;
  const step=()=>{
    if(!musicOn)return;
    const o=actx.createOscillator(),g=actx.createGain();
    o.type='triangle';o.frequency.value=N[i++%N.length];
    g.gain.setValueAtTime(.05,actx.currentTime);g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+.35);
    o.connect(g).connect(actx.destination);o.start();o.stop(actx.currentTime+.36);
    mt=setTimeout(step,300);
  };
  step();
}

// ---------- disegno ----------
function resize(){cv.width=innerWidth;cv.height=innerHeight;c.imageSmoothingEnabled=false;}
addEventListener('resize',resize);resize();

function drawMap(){
  const x0=Math.max(0,Math.floor(cam.x/T)),y0=Math.max(0,Math.floor(cam.y/T));
  const x1=Math.min(W-1,Math.floor((cam.x+cv.width)/T)),y1=Math.min(HT-1,Math.floor((cam.y+cv.height)/T));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const i=y*W+x,h=tiles[i],px=x*T,py=y*T;
    if(h>0){
      c.fillStyle=['#8d6e63','#78909c','#a1887f','#607d8b'][i%4];c.fillRect(px,py,T,T);
      c.fillStyle='rgba(0,0,0,.25)';c.fillRect(px+3,py+3,T-6,T-6);
      c.fillStyle='#ffe082';
      for(const [wx,wy] of [[7,7],[19,7],[7,19],[19,19]])c.fillRect(px+wx,py+wy,5,5);
      if(h<60){c.fillStyle=`rgba(0,0,0,${(1-h/60)*.6})`;c.fillRect(px,py,T,T);}
    }else if(x%12<2||y%10<2){
      c.fillStyle='#455a64';c.fillRect(px,py,T,T);
      c.fillStyle='#ffee58';if(x%12===0&&y%10>=2)c.fillRect(px+14,py+4,4,8);
    }else{c.fillStyle=(x+y)%2?'#558b2f':'#4caf50';c.fillRect(px,py,T,T);}
  }
}
function drawHero(x,y,h,dead,fly,name,hp,mhp){
  const [m,a]=SKC[h],big=h==='muscle'?1.3:1,yy=fly?y-14:y;
  c.save();if(dead)c.globalAlpha=.3;
  c.fillStyle='rgba(0,0,0,.35)';c.beginPath();c.ellipse(x,y+14,10,4,0,0,7);c.fill();
  c.fillStyle='#212121';c.fillRect(x-8,yy+6,6,7);c.fillRect(x+2,yy+6,6,7);       // piedi sotto la testa
  c.fillStyle=m;c.fillRect(x-7,yy-4,14,11);                                     // corpo
  c.fillStyle=a;c.fillRect(x-2,yy-2,4,6);                                       // stemma
  c.beginPath();c.arc(x-13,yy+1,5*big,0,7);c.arc(x+13,yy+1,5*big,0,7);c.fillStyle=m;c.fill(); // mani grandi
  c.beginPath();c.arc(x,yy-11,11,0,7);c.fill();                                 // testa grossa
  c.fillStyle=h==='spider'?'#fff':a;c.fillRect(x-6,yy-13,4,3);c.fillRect(x+2,yy-13,4,3);      // occhi
  c.fillStyle='#000';c.fillRect(x-4,yy-7,8,1);
  c.restore();
  c.fillStyle='#fff';c.font='10px monospace';c.textAlign='center';c.fillText(name,x,yy-28);
  if(mhp){c.fillStyle='#000';c.fillRect(x-14,yy-24,28,4);c.fillStyle='#e53935';c.fillRect(x-14,yy-24,28*hp/mhp,4);}
}
function drawPed(e){
  const x=e[1],y=e[2];
  c.fillStyle='rgba(0,0,0,.3)';c.beginPath();c.ellipse(x,y+8,6,2.5,0,0,7);c.fill();
  c.fillStyle='#ffcc80';c.beginPath();c.arc(x,y-7,6,0,7);c.fill();
  c.fillStyle=e[5]?'#b71c1c':e[3];c.fillRect(x-4,y-2,8,8);
  c.fillStyle='#212121';c.fillRect(x-4,y+6,3,3);c.fillRect(x+1,y+6,3,3);
  if(e[4]){
    const s=I[LG].say[e[4]]||'';c.font='11px monospace';
    const w=c.measureText(s).width+8;
    c.fillStyle='#fff';c.fillRect(x-w/2,y-36,w,14);
    c.fillStyle='#000';c.textAlign='center';c.fillText(s,x,y-26);
  }
}
function frame(){
  requestAnimationFrame(frame);
  c.fillStyle='#1b1b1b';c.fillRect(0,0,cv.width,cv.height);
  if(!ready)return;
  if(mine){cam.x=mine[3]-cv.width/2;cam.y=mine[4]-cv.height/2;}
  c.save();c.translate(-Math.round(cam.x),-Math.round(cam.y));
  drawMap();
  for(const e of world.e)drawPed(e);
  for(const p of world.p)drawHero(p[3],p[4],p[2],p[10],p[11],p[1],p[5],p[6]);
  for(const p of world.p)if(p[13]){                                            // unibeam
    c.strokeStyle='rgba(255,235,59,.85)';c.lineWidth=10;c.beginPath();
    c.moveTo(p[3],p[4]);c.lineTo(p[3]+Math.cos(p[14])*600,p[4]+Math.sin(p[14])*600);c.stroke();
  }
  for(const j of world.j){
    c.fillStyle=j[2]==='missile'?'#ffb300':'#eeeeee';
    c.beginPath();c.arc(j[0],j[1],j[2]==='missile'?4:5,0,7);c.fill();
  }
  for(const f of fx){
    f.life-=.016;const al=Math.max(0,f.life/.45);c.globalAlpha=al;
    if(f.t==='beam'){c.strokeStyle=f.c;c.lineWidth=4;c.beginPath();c.moveTo(f.x,f.y);
      c.lineTo(f.x+Math.cos(f.a)*f.len,f.y+Math.sin(f.a)*f.len);c.stroke();}
    else if(f.t==='ring'){c.strokeStyle='#fff';c.lineWidth=3;c.beginPath();c.arc(f.x,f.y,f.r*(1.2-al*.2),0,7);c.stroke();}
    c.globalAlpha=1;
  }
  fx=fx.filter(f=>f.life>0);
  c.restore();
}
frame();
