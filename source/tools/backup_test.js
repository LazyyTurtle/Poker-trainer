// Backups in the home screen version: reminder, share sheet, cancelling, restoring on an empty phone, wrong files.
const {chromium}=require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright');const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert'),SH=process.env.SHOTS||require('os').tmpdir();
const serve=(D,port)=>http.createServer((q,r)=>{let u=q.url.split('?')[0];if(u==='/')u='/index.html';if(!fs.existsSync(D+u)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':{html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',woff2:'font/woff2',webmanifest:'application/json'}[u.split('.').pop()]||'image/png'});r.end(fs.readFileSync(D+u))}).listen(port);
const A=serve(path.join(__dirname,'../pwa'),8094),B=serve(path.join(__dirname,'../dist'),8095),DAY=864e5,sp=JSON.parse(fs.readFileSync(path.join(__dirname,'../pwa/data/preflop.json'))).spots;
const mk=(...days)=>days.map(d=>{const t=Date.now()-d*DAY-1e5;return{id:'s'+t,start:t,items:Array.from({length:20},(_,i)=>({s:sp[i].id,g:'open-UTG',h:Object.keys(sp[i].hands)[3],x:'As7d',y:'Raise 2.5',k:i<4?'r':'w',a:0,c:0,l:i===2?.4:0,w:1,m:[0,0,0],t:t+i}))}});
(async()=>{const b=await chromium.launch(),errs=[];
const open=async(ses,last,port=8094)=>{const p=await(await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,serviceWorkers:'block',acceptDownloads:true})).newPage();p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(([s,l])=>{if(!localStorage['pt.sessions']&&s.length){localStorage['pt.sessions']=JSON.stringify(s);if(l)localStorage['pt.backup']=l}
window.__shared=[];window.__mode='ok';navigator.canShare=d=>!!d.files;navigator.share=async d=>{if(!navigator.userActivation.isActive)throw new DOMException('x','NotAllowedError');if(window.__mode==='cancel')throw new DOMException('x','AbortError');window.__shared.push({keys:Object.keys(d),name:d.files[0].name,type:d.files[0].type,text:await d.files[0].text()})}},[ses,last]);
await p.goto('http://localhost:'+port+'/');await p.waitForSelector('#start');await p.evaluate(()=>document.fonts.ready);return p};
const said=(p,re)=>p.waitForFunction(r=>new RegExp(r).test(document.querySelector('#backed').textContent),re);
const has=(p)=>p.locator('#remind').count();
// when it reminds
let p;for(const [ses,last,want,why] of [[[],0,0,'nothing played'],[mk(3,1),0,0,'new player'],[mk(20,1),0,1,'never saved'],[mk(30,1),Date.now()-16*DAY,1,'16 days old'],[mk(30,1),Date.now()-14*DAY,0,'exactly two weeks'],[mk(30,20),Date.now()-16*DAY,0,'nothing new since']]){p=await open(ses,last);assert.equal(await has(p),want,why);await p.context().close()}
// from the reminder
p=await open(mk(30,1),Date.now()-16*DAY);assert((await p.textContent('.rem')).includes('16 days ago'));await p.screenshot({path:SH+'/b-remind.png'});
await p.evaluate(()=>{window.__mode='cancel'});await p.click('#remind');await p.waitForTimeout(200);assert.equal(await has(p),1);
await p.evaluate(()=>{window.__mode='ok'});await p.click('#remind');await p.waitForFunction(()=>/Backup saved/.test(document.querySelector('.rem')?.textContent));assert.equal(await has(p),0);await p.screenshot({path:SH+'/b-saved.png'});
const f=(await p.evaluate(()=>window.__shared))[0];assert.deepEqual(f.keys,['files']);assert.match(f.name,/^GTO Trainer backup \d{4}-\d\d-\d\d\.txt$/);assert.equal(f.type,'text/plain');assert(f.text.startsWith('PT1.'));
await p.reload();await p.waitForSelector('#start');assert.equal(await p.locator('.rem').count(),0);
// from the menu
await p.click('#backup summary');assert((await p.textContent('#backup')).includes('Last saved today'));await p.evaluate(()=>{window.__mode='cancel'});await p.click('#keepfile');await said(p,'No backup saved');await p.evaluate(()=>{window.__mode='ok'});await p.click('#keepfile');await said(p,'^Backup saved');await p.waitForTimeout(200);await p.screenshot({path:SH+'/b-menu.png'});
// restore on an empty phone, twice, then on one with other hands, then wrong files
const file=t=>({name:f.name,mimeType:'text/plain',buffer:Buffer.from(t)}),count=p=>p.evaluate(()=>JSON.parse(localStorage['pt.sessions']||'[]').reduce((n,s)=>n+s.items.length,0));
p=await open([]);await p.setInputFiles('#file',file(f.text));await said(p,'40 hands added');assert.equal(await count(p),40);await p.setInputFiles('#file',file(f.text));await said(p,'already have');assert.equal(await count(p),40);
p=await open(mk(5));await p.setInputFiles('#file',file(f.text));await said(p,'40 hands added');assert.equal(await count(p),60);
for(const bad of ['hello','',f.text.slice(0,200),'PT1.AAAA']){await p.setInputFiles('#file',file(bad));await said(p,'isn’t a backup');assert.equal(await count(p),60)}
await p.click('#keepfile');await p.waitForFunction(()=>window.__shared.length===1);
// no share sheet: downloads instead
p=await open(mk(2));await p.evaluate(()=>{navigator.canShare=undefined});await p.click('#backup summary');const[d]=await Promise.all([p.waitForEvent('download'),p.click('#keepfile')]);assert.equal(d.suggestedFilename(),f.name);
// the version in Claude saves to the account, so it has no backup menu
p=await open(mk(30,1),0,8095);assert.equal(await p.locator('#backup,.rem').count(),0);
assert.deepEqual(errs,[]);await b.close();A.close();B.close();console.log('backup ok')})().catch(e=>{console.error(e.stack.slice(0,900));process.exit(1)})
