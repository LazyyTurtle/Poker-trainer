// Screens for the fixes: an open session is never thrown away silently, and a failed save says so.
const {chromium}=require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright');const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert'),os=require('os');
const DIST=path.resolve(__dirname,'../dist'),TY={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json'},SH=os.tmpdir()+'/shots';fs.mkdirSync(SH,{recursive:true});
const sv=http.createServer((q,r)=>{let u=q.url.split('?')[0];if(u==='/')u='/index.html';const f=path.join(DIST,u);if(!f.startsWith(DIST)||!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':TY[f.split('.').pop()]||'text/plain'});r.end(fs.readFileSync(f))}).listen(8098);
(async()=>{const b=await chromium.launch(),errs=[],U='http://localhost:8098/';const open=async(init,vp)=>{const c=await b.newContext({viewport:vp||{width:390,height:760},permissions:['clipboard-read','clipboard-write']}),p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));if(init)await p.addInitScript(init);await p.goto(U);await p.waitForSelector('#start');return p};
const play=async(p,n,which='first')=>{for(let i=0;i<n;i++){await p.waitForSelector('.acts button');await p.waitForTimeout(260);await p.locator('.acts button')[which]().click();await p.waitForSelector('#next');await p.waitForTimeout(360);await p.click('#next')}};
const at=p=>p.textContent('.top p');
// leaks: carry on, cancel, swap
let p=await open();await p.click('#start');await play(p,5);
for(let i=0;i<15&&!(await p.evaluate(()=>JSON.parse(localStorage['pt.sessions'])[0].items.some(x=>x.l>0)));i++)await play(p,1,'last');
const h=await at(p);await p.click('#tab-leaks');await p.click('[data-g]');await p.waitForSelector('#ask[open]');assert((await p.textContent('#ask')).includes('hand '+h.split(' ')[0]+' of 20'));await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:SH+'/f-ask.png'});
await p.click('#keep');await p.waitForSelector('.acts button');assert.equal(await at(p),h);
await p.click('#tab-leaks');await p.click('[data-g]');await p.click('#cancel');assert(await p.isVisible('.map'));await p.click('#tab-practice');await p.waitForSelector('.acts button');assert.equal(await at(p),h);
await p.click('#tab-leaks');await p.click('[data-g]');await p.click('#swap');await p.waitForSelector('.acts button');assert.equal(await at(p),'1 of 20');
await p.click('#tab-leaks');await p.click('[data-g]');await p.waitForTimeout(400);assert.equal(await p.isVisible('#ask'),false);
// storage blocked from the start: warned before the first hand, and the copy still works
p=await open(()=>{Storage.prototype.setItem=()=>{throw new DOMException('no','QuotaExceededError')}});assert(await p.isVisible('.warn'));assert(!(await p.textContent('#saved')).includes('are saved on this device'));
await p.click('#start');await play(p,20);await p.waitForSelector('#done');assert(await p.isVisible('.warn'));await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:SH+'/f-warn.png'});await p.click('#rescue');await p.waitForFunction(()=>/Notes to keep/.test(document.getElementById('moved')?.textContent));assert((await p.evaluate(()=>navigator.clipboard.readText())).startsWith('PT1.'));await p.screenshot({path:SH+'/f-copied.png'});
// full part way: only the results are refused
p=await open(()=>{const o=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='pt.sessions')throw new DOMException('full','QuotaExceededError');return o.call(this,k,v)}});assert(!(await p.isVisible('.warn')));await p.click('#start');await play(p,1);await p.click('#tab-home');assert(await p.isVisible('.warn'));
// the account has them, so no alarm
p=await open(()=>{Storage.prototype.setItem=()=>{throw new Error('no')};window.claude={use:async n=>n==='user'?{id:async()=>'u'}:{collection:()=>({limit:()=>({get:async()=>({metadata:{},docs:[]})}),doc:()=>({set:async()=>{}})})}}});await p.waitForFunction(()=>/privately to your account/.test(document.getElementById('saved')?.textContent));assert(!(await p.isVisible('.warn')));
p=await open();assert(!(await p.isVisible('.warn')));
assert.deepEqual(errs,[]);await b.close();sv.close();console.log('fixes ok')})().catch(e=>{console.error(e);process.exit(1)});
