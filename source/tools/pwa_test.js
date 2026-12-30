// The home screen version: opens, installs, moves results, plays offline, updates. Pass a folder holding the old Preflop trainer
// (commit 80bb55d of the repo) to also check that this version takes over from it.
const {chromium}=require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright');const fs=require('fs'),http=require('http'),path=require('path'),assert=require('assert');
const os=require('os'),TMP=fs.mkdtempSync(os.tmpdir()+'/pwa-'),ROOT=TMP+'/site',OLDS=process.argv[2]&&path.resolve(process.argv[2]),BASE='/Poker-trainer/',APP=BASE,T={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};
fs.cpSync(__dirname+'/../pwa',ROOT,{recursive:true});require('../pwa/logic.js');
// four made-up sessions played today
const L=globalThis.T,D=f=>JSON.parse(fs.readFileSync(ROOT+'/data/'+f)),spots=D('preflop.json').spots,by=Object.fromEntries(spots.map(s=>[s.id,s]));let sd=5;const rnd=()=>(sd=sd*16807%2147483647)/2147483647;const real=[];
for(let d=0;d<4;d++){const t=Date.now()-1000*(100-d*25);real.push({id:'s'+t,start:t,kind:'daily',items:L.queue(spots,real,t,rnd).map((q,j)=>{const s=by[q.s],p=q.h?{hand:q.h,w:1}:L.pickHand(s,rnd),e=s.hands[p.hand],a=Math.floor(rnd()*s.actions.length),m=[0,0,0],h=p.hand;s.actions.forEach((x,k)=>m[L.kindIndex(x.kind)]+=Math.round(e[1][k]*100));return{s:s.id,g:L.gid(s),h,x:h[0]+'s'+h[1]+(h[2]==='s'?'s':'d'),k:q.k,a,c:L.kindIndex(s.actions[a].kind),l:L.grade(e,a).loss,w:p.w,m,t:t+j,y:'Fold'}})})}
const SH=os.tmpdir()+'/shots';fs.mkdirSync(SH,{recursive:true});let down=false,cur=ROOT;
const sv=http.createServer((q,r)=>{if(down)return q.destroy();let u=decodeURI(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(cur,u.replace(BASE,'/'));if(!f.startsWith(cur)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'text/plain'});r.end(fs.readFileSync(f))}).listen(8123);
const U='http://localhost:8123';
(async()=>{const b=await chromium.launch();const opt={viewport:{width:390,height:760},hasTouch:true,permissions:['clipboard-read','clipboard-write']};
const watch=(p,e)=>{p.on('pageerror',x=>e.push(x.message));p.on('console',m=>m.type()==='error'&&e.push(m.text()))};const errs=[];
// old copy with the real saved hands gives a code
const a=await b.newContext(opt),pa=await a.newPage();watch(pa,errs);await pa.addInitScript(s=>localStorage['pt.sessions']??=JSON.stringify(s),real);await pa.goto(U+APP);await pa.waitForSelector('#start');
await pa.click('#view>details:last-of-type summary');await pa.click('#copy');await pa.waitForFunction(()=>/Copied/.test(document.getElementById('moved').textContent));const code=await pa.evaluate(()=>navigator.clipboard.readText());console.log('code length',code.length,'for',real.length,'sessions');const sa=await pa.evaluate(()=>document.querySelector('.streak').innerText);await a.close();
// a fresh phone that already visited the OLD app first
const c=await b.newContext(opt),p=await c.newPage();const e2=[];if(OLDS){cur=OLDS;await p.goto(U+BASE);await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForTimeout(800);assert.equal(await p.title(),'Preflop trainer');await p.evaluate(()=>localStorage.setItem('old','kept'))}
watch(p,e2);cur=ROOT;await p.goto(U+APP).catch(()=>{});await p.waitForFunction(()=>document.title==='Poker trainer',null,{timeout:15000});if(OLDS){console.log('old app replaced itself on the first open');assert.equal(await p.evaluate(()=>localStorage.old),'kept')}await p.waitForSelector('.install');await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:SH+'/p-safari.png'});
await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(()=>navigator.serviceWorker.controller);
// wrong text, then the code
await p.click('#view>details:last-of-type summary');await p.evaluate(()=>navigator.clipboard.writeText('hello'));await p.click('#paste');await p.waitForSelector('#code:not([hidden])');assert.match(await p.textContent('#moved'),/isn’t a results code/);
await p.fill('#code',code.slice(0,200));await p.waitForFunction(()=>/full results/.test(document.getElementById('moved').textContent));
await p.fill('#code',code);await p.waitForFunction(()=>/added/.test(document.getElementById('moved')?.textContent));console.log(await p.textContent('#moved'));
assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage['pt.sessions']).map(s=>s.items)),[...real].sort((x,y)=>x.start-y.start).map(s=>s.items));assert.equal(await p.evaluate(()=>document.querySelector('.streak').innerText),sa);
await p.evaluate(c=>navigator.clipboard.writeText(c),code);await p.click('#paste');await p.waitForFunction(()=>/already have/.test(document.getElementById('moved')?.textContent));await p.screenshot({path:SH+'/p-moved.png'});
// offline: full session
down=true;await p.reload();await p.waitForSelector('#start');await p.click('#start');for(let i=0;i<20;i++){await p.waitForSelector('.acts button');if(i===1)await p.screenshot({path:SH+'/p-play.png'});await p.waitForTimeout(260);await p.click('.acts button');await p.waitForSelector('#next');await p.waitForTimeout(360);await p.click('#next')}await p.waitForSelector('#done');await p.click('#done');await p.waitForSelector('#start');
console.log('offline session played, sessions now',await p.evaluate(()=>JSON.parse(localStorage['pt.sessions']).length));
// update
down=false;const sw=ROOT+'/sw.js',was=fs.readFileSync(sw,'utf8'),cs=ROOT+'/index.html',wi=fs.readFileSync(cs,'utf8');fs.writeFileSync(sw,was.replace(/VERSION = '\w+'/,"VERSION = 'next'"));fs.writeFileSync(cs,wi.replace('<title>Poker trainer','<title>Poker trainer 2'));
try{await p.goto(U+APP);await p.waitForTimeout(2500);const t1=await p.title();await p.goto('about:blank');await p.goto(U+APP);await p.waitForTimeout(2500);const t2=await p.title();console.log('update:',t1,'->',t2);assert.equal(t2,'Poker trainer 2');assert.equal((await p.evaluate(()=>caches.keys())).filter(k=>k.startsWith('gto')).length,1)}finally{fs.writeFileSync(sw,was);fs.writeFileSync(cs,wi)}
console.log('errors',[...errs,...e2.filter(x=>!/ERR_|Failed to load/.test(x))]);await b.close();sv.close();console.log('pwa ok')})().catch(e=>{console.error(e);process.exit(1)});
