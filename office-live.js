export function mount(host,isOld){
const root=host.attachShadow({mode:'open'})
root.innerHTML=`<style>
:host{display:block;margin:16px 0;background:white;border-radius:18px;overflow:hidden;color:#17364b}
:host([hidden]){display:none}
header,li{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:12px 16px}
header{background:#193951;color:white}strong{margin-right:auto}button,select{font:inherit;padding:6px 10px;background:#fff;color:#17364b;border:none;border-radius:8px;cursor:pointer}
main{display:grid;grid-template-columns:minmax(0,1fr) 295px}
figure{margin:0;background:radial-gradient(#fff,#deebed);display:grid;align-items:center}
li{cursor:pointer}li[aria-pressed=true]{background:#e2f6ef}#progress{overflow-wrap:anywhere;padding:10px;background:#eaf6fa;color:#173d56;border-radius:10px}
canvas{cursor:pointer;display:block;width:100%}ul{list-style:none;padding:0;margin:0}li{border-bottom:1px solid #edf0f2;gap:2px;font-size:15px}
small{width:100%;color:#547080;font-size:13px}em{font-style:normal;font-weight:bold;color:#50677a}
.running,.success{color:#06755e}.failed,.partial,.review,.retry_wait{color:#bb4327}
footer{padding:10px 16px;font-size:13px;color:#466175} @media(max-width:820px){main{display:block}strong{width:100%}}
</style><header><strong>分隊智慧辦公室</strong><select id="mode" aria-label="動畫模式"><option>自動節能</option><option>標準模式</option><option>省電模式</option></select><button id="pause">暫停動畫</button><button id="close">收合</button></header>
<main><figure><canvas id="cv" width="1060" height="610" aria-label="四個工作站與排程送件員"></canvas><figcaption id="progress" role="status" hidden></figcaption></figure><ul></ul></main>
<footer id="info"></footer>`
const $=id=>root.getElementById(id),cv=$('cv'),bg=cv.cloneNode(),fg=cv.getContext('2d');let c=bg.getContext('2d');
const P=(u,v,z=0)=>[480+u-v,144+(u+v)*.42-z],ink='#213b53',white='#fff',red='#e25439';
function poly(a,f,s){c.beginPath();a.forEach(([x,y])=>c.lineTo(x,y));if(f){c.closePath();c.fillStyle=f;c.fill()}if(s){c.strokeStyle=s;c.lineWidth=1;c.stroke()}}
function line(x,y,X,Y,f,w=2){c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.lineWidth=w;c.strokeStyle=f;c.lineCap='round';c.stroke()}
function oval(x,y,w,h,f){c.beginPath();c.ellipse(x,y,w,h,0,0,7);c.fillStyle=f;c.fill()}
function rect(x,y,w,h,r,f){c.fillStyle=f;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
function txt(x,y,t,f,size=15){c.fillStyle=f;c.font='bold '+size+'px "Microsoft JhengHei", sans-serif';c.textAlign='center';c.fillText(t,x,y)}
function box(u,v,z,w,d,h,t,a,b){let p=(i,j,k)=>P(u+w*i,v+d*j,z+h*k);poly([p(0,1,0),p(1,1,0),p(1,1,1),p(0,1,1)],a);poly([p(1,0,0),p(1,1,0),p(1,1,1),p(1,0,1)],b);poly([p(0,0,1),p(1,0,1),p(1,1,1),p(0,1,1)],t)}
function plant(u,v){let [x,y]=P(u,v);oval(x,y,28,10,'#30465928');rect(x-15,y-29,30,28,8,'#f8f5eb');oval(x,y-26,16,6,'#835641');for(let i=-2;i<=2;i++){c.save();c.translate(x,y-26);c.rotate(i*.56);oval(0,-18,8,23,i%2?'#2e806f':'#58a481');c.restore()}}
box(0,0,-20,550,450,20,'#f5e3c9','#b49074','#937867');
for(let i=0;i<550;i+=50)for(let j=0;j<450;j+=50)poly([P(i,j),P(i+50,j),P(i+50,j+50),P(i,j+50)],(i+j)%100?'#f6e8d4':'#f2e0c7','#e9d6bc');
box(-10,-10,0,10,460,130,'#fff','#a6bdc6','#d5e5ea');box(0,-10,0,550,10,130,'#fff','#bed5de','#92aeba');
box(0,0,0,550,3,9,white,ink,ink);box(0,0,0,3,450,9,white,ink,ink);
for(let j of [55,245]){c.save();c.transform(1,-.42,0,1,...P(0,j+145,115));rect(-5,-5,155,88,2,white);rect(0,0,145,78,0,'#98d4eb');if(j===55)oval(100,20,12,12,'#fff2c2');for(let i=0;i<9;i++)rect(i*16,40+i%3*8,17,38-i%3*8,0,'#70afc4');for(let i of [47,96])rect(i,0,4,78,0,white);rect(0,35,145,4,0,white);c.restore();box(0,j,28,10,145,6,white,'#a4b3bb','#a4b3bb')}
c.save();c.transform(1,.42,0,1,...P(18,0,109));rect(0,0,180,52,5,ink);txt(90,34,'消防分隊  119',white,23);oval(222,24,24,24,ink);oval(222,24,20,20,white);line(222,24,222,9,ink,3);line(222,24,233,28,red,3);c.restore();
for(let u of [302,346,390,434,478]){box(u,5,0,42,34,98,'#f98665','#c84936','#983b31');c.save();c.transform(1,.42,0,1,...P(u,39,89));for(let j=0;j<3;j++)rect(10,j*5,21,2,1,'#84372e');rect(31,29,4,16,1,'#ffe6b3');rect(0,64,42,7,0,'#ffdf78');c.restore()}
plant(43,42);plant(48,420);plant(519,42);plant(514,415);
for(let u of [90,337]){box(u,395,0,99,31,39,'#ffce93','#537388',ink);for(let i=0;i<7;i++)box(u+7+i*7,401,39,6,18,24+i%3*4,[red,white,ink][i%3],['#c74e36','#e2e8ed','#305370'][i%3],ink);plant(u+81,410)}
// 茶水區
box(482,100,0,62,65,43,'#ecd5ad','#ac734e','#905736')
box(479,97,43,68,71,6,'#ffe1ab','#daa271','#c88d60')
box(489,108,49,31,30,36,'#63798b',ink,'#364d60')
let [cx,cy]=P(505,139,65)
rect(cx-9,cy-9,18,17,3,'#102637');rect(cx-6,cy,12,8,2,white)
oval(cx,cy-13,3,2,'#76f3c7')
oval(cx+35,cy+12,13,10,'#23897a');oval(cx+35,cy+3,9,3,'#80ceaf')
line(cx+26,cy+12,cx+18,cy+5,'#23897a',5)
const desks=[[139,116],[390,116],[390,312],[139,312]],names=['LINE 收件','AI 分析','郵件同步','差勤採集'];
function human(x,y,n,walk,beat,dir=1){
c.save();c.translate(x,y);c.scale(dir,1);oval(0,0,23,7,'#24364c30');let f=n===3?'#f4f6fa':n===4?'#db5038':'#254867',skin='#ffc599';
for(let i of [-1,1]){let a=i*(8+walk*8);line(i*6,-23,a,-5,ink,10);rect(a-5,-8,14,9,4,'#13283f')}
c.translate(0,-Math.abs(walk)*3);rect(-15,-47,30,31,8,f);rect(-14,-27,28,4,0,'#ffcc57');rect(5,-41,6,5,1,red);
for(let i of [-1,1]){let a=i*18,b=-30+beat*i*4;line(i*12,-40,a,b,f,9);oval(a,b,5,5,skin)}
if(n===1||n===2)oval(-16,-66,11,10,'#3c3033');oval(0,-59,20,20,'#293544');rect(-17,-69,35,31,13,skin);oval(-16,-54,5,5,skin);oval(-6,-71,14,6,'#293544');for(let i of [-4,11])oval(i,-55,2,3,ink);line(2,-47,7,-47,'#b96348',1.5);
if(n===3||n===1)for(let i of [-4,11]){c.strokeStyle=ink;c.lineWidth=1.6;c.strokeRect(i-6,-60,12,10)}
if(n===0||n===4){oval(0,-71,21,12,f);rect(-19,-72,44,6,3,ink);rect(1,-79,7,7,2,'#ffce63')}
c.restore()}

const mode=$('mode'), stops=[[205,183],[321,183],[321,250],[205,250]]
const labels={success:'成功',failed:'失敗',partial:'部分完成',review:'待核對',running:'執行中',waiting:'等待中',retry_wait:'等待重試',unknown:'無紀錄',idle:'待命',old:'回報過期',offline:'未連線'}
let report,rows=[],timer,t=0,last=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,visible=true,stage=0,from=0,start=-10,old=false
const time=x=>x&&Number.isFinite(Date.parse(x))?new Date(x).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false}):'時間待確認'
const today=x=>new Date(x+28800000).toISOString().slice(0,10)
let position=stops[0],origin=position,rest=null,coffee=false
const bar=[536,207]
function drink(x,y,elapsed){
 const lift=elapsed<2?0:Math.max(0,Math.sin((elapsed-2)*1.6))
 const X=x+23-14*lift,Y=y-33-14*lift
 line(x+18,y-30,X+6,Y+6,'#ffc599',7)
 rect(X-9,Y,18,14,4,coffee?'#fff4db':'#7ce1b9')
 oval(X,Y,9,3,coffee?'#693a24':'#859633')
 for(let i of [-4,4]){
 const h=(elapsed*13+i+10)%19
 line(X+i,Y-h-4,X+i+Math.sin(h/3)*3,Y-h-9,'#ffffffcf',2)
 }
}
let selected=-1
function showProgress(i){
 selected=i
 const output=$('progress')
 output.hidden=i<0
 root.querySelectorAll('li').forEach((li,n)=>li.setAttribute('aria-pressed',String(n===i)))
 if(i<0)return
 const [status,detail]=rows[i]
 const job=report?.items.find(x=>x.name===['LINE 匯出與分析','','郵件同步與分析','','排程與 AI 佇列'][i])
 output.textContent=[[...names,'背景排程'][i],labels[status],detail,!old&&job?.note].filter(Boolean).join(' · ')
}
cv.onclick=e=>{
 const bounds=cv.getBoundingClientRect(),x=(e.clientX-bounds.left)*cv.width/bounds.width,y=(e.clientY-bounds.top)*cv.height/bounds.height
 let closest=78,index=-1
 ;[...desks,position].forEach(([u,v],i)=>{
  const [a,b]=P(u,v),distance=Math.hypot(x-a,y-b+(i===4?38:48))
  if(distance<closest){closest=distance;index=i}
 })
 if(rows.length)showProgress(selected===index?-1:index)
}
function update(r){
 report=r
 old=!!r&&(!Number.isFinite(Date.parse(r.reported_at))||isOld(r))
 const m=r?.center||{},same=r&&!old&&today(Date.now())===today(Date.parse(r.reported_at))
 const slot=same&&m.t?.filter(x=>['08','10','14'].includes(x[0])).sort().pop()
 function job(name){
 const j=r?.items.find(x=>x.name===name)
 return [j?.status,j?time(j.at):'尚無回報']
 }
 const data=[job('LINE 匯出與分析'),[m.b?'running':m.b==null?null:m.q?'waiting':'idle','等待 '+(m.q??'—')+' 件'],job('郵件同步與分析'),slot?[slot[2],slot[0]+':00 時段 · 紀錄 '+(slot[1]||'—')]:[same?'waiting':'unknown','今天尚無採集紀錄'],job('排程與 AI 佇列')]
 const before=rows
 rows=data.map(([s,d])=>[!r?'offline':old?'old':Object.hasOwn(labels,s)?s:'unknown',!r?'請確認登入與連線':old?'請重新整理':d])
 const ul=root.querySelector('ul');ul.replaceChildren()
 rows.forEach(([s,d],i)=>{
 const li=document.createElement('li')
 for(const [tag,text] of [['b',[...names,'背景排程'][i]],['em',labels[s]],['small',d]]){
 const el=document.createElement(tag);el.textContent=text;el.className=tag==='em'?s:'';li.append(el)}
 li.tabIndex=0;li.setAttribute('role','button')
 li.onclick=()=>showProgress(selected===i?-1:i)
 li.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();li.click()}}
 ul.append(li)})
 showProgress(selected)
 const next=rows.findIndex(([s,d],i)=>i<4&&s==='running'&&before[i]?.[0]!==s)
 const free=r&&!old&&m.b===false&&!m.q&&!rows.some(([s])=>s==='running')
 if(!free&&rest!==null){origin=position;rest=null;start=t;from=(stage+1)%4}
 if(next>=0){origin=position;from=stage===next?(next+3)%4:stage;stage=next;start=t}
 if(!r||old)start=-10
 refresh()
}
function render(){
 const active=rows.slice(0,4).some(x=>x[0]==='running')
 const moving=t-start<2.4&&from!==stage
 const idle=report&&!old&&!moving&&!active&&rows[1][0]==='idle'&&!report.center.q&&rows[4][0]!=='running'
 if(idle&&rest===null){rest=t;origin=stops[stage]}
 const clock=idle?(t-rest)%40:0,phase=clock%20
 coffee=clock>=20
 const walking=idle&&(phase>=3&&phase<7||phase>=15&&phase<19)
 const sipping=idle&&phase>=7&&phase<15
 const fps=mode.selectedIndex===2?10:mode.selectedIndex===1?24:idle?10:!moving&&!active?2:innerWidth<820||rows[1][0]==='running'?10:24
 const hint=(paused?'動畫已暫停':fps+' FPS 上限')+'　·　'+(report?'回報 '+time(report.reported_at):'尚無有效回報')+'　·　送件表示工作站開始執行，僅顯示狀態。'
 if($('info').textContent!==hint)$('info').textContent=hint
 const a=origin,b=stops[stage],s=moving?(t-start)/2.4:1,color='#e55836',e=['','','件']
 c=fg;c.drawImage(bg,0,0)
let runner=[a[0]+(b[0]-a[0])*s,a[1]+(b[1]-a[1])*s];
if(idle){
 const k=Math.max(0,Math.min(1,(Math.min(phase-3,19-phase))/4))
 runner=origin.map((v,i)=>v+(bar[i]-v)*k)
}
position=runner;
[...desks,runner].map(([u,v],i)=>({u,v,i})).sort((a,b)=>a.u+a.v-b.u-b.v).forEach(({u,v,i})=>{
let [x,y]=P(u,v),on=rows[i][0]==='running',beat=Math.sin(t*13);
if(i===4){rect(x-33,y+10,66,20,8,rows[4][0]==="running"?"#077966":ink);txt(x,y+25,sipping?(coffee?"喝咖啡":"泡茶"):"排程",white,13);human(x,y,4,moving||walking?beat:0,moving?beat:rows[4][0]==="running"?Math.sin(t*2):0,idle?(phase<15?1:-1):b[0]-b[1]>a[0]-a[1]?1:-1);if(sipping)drink(x,y,phase-7);if(moving){rect(x-16,y-43,32,23,3,color);rect(x-12,y-47,25,6,1,white);txt(x,y-26,e[2],white,13)}return}
oval(x,y+4,91,28,'#59472d21');rect(x-34,y-71,45,54,12,'#45647a');human(x-8,y-12+(on?beat*1.7:0),i,0,on?beat:0);
for(let j of [-53,48])box(u+j,v+15,0,8,28,39,ink,'#536778',ink);
box(u-61,v+6,38,122,47,8,'#ffcf91','#cb8b55','#a9693e');
box(u-3,v+16,46,31,12,2,ink,'#617e91',ink);
box(u+30,v+15,46,5,33,34,ink,'#35516a','#3e5e75');
let [mx,my]=P(u+35,v+31,64);oval(mx,my,3,3,on?'#86ffd2':'#adc0cc');
box(u-44,v+19,46,22,24,4,on?color:white,'#c1cad1','#b7bdc0');
if(on){for(let j=0;j<3;j++){let h=6+Math.sin(t*8+j)*4;rect(x+39+j*6,y-70-h,4,h,2,'#138d7a')}}
if(i===0)c.translate(-83,-16);rect(x-47,y+33,94,28,10,on?'#087c70':ink);txt(x,y+52,names[i],white,15);if(i===0)c.translate(83,16);
});

 return idle||moving||active||rows[4][0]==='running'?fps:0
}
function refresh(){
 clearTimeout(timer);last=performance.now()
 $('pause').textContent=paused?'繼續動畫':'暫停動畫'
 if(host.hidden||document.hidden||!visible)return
 if(report&&!old&&isOld(report))return update(report)
 const fps=render()
 timer=setTimeout(()=>{if(!paused&&fps)t+=Math.min(.4,(performance.now()-last)/1000);refresh()},!paused&&fps?1000/fps:10000)
}
$('close').onclick=()=>document.getElementById('officeToggle').click()
$('pause').onclick=()=>{paused=!paused;refresh()}
mode.onchange=refresh
document.addEventListener('visibilitychange',refresh)
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh()}).observe(host)
return {update,refresh}
}
