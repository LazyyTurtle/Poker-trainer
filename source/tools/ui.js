const {chromium}=require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright');
// Plays three full sessions at three screen sizes, with a reload in the middle and stand-in account saving.
const http=require('http'),fs=require('fs'),path=require('path'),DIST=path.resolve(__dirname,'../dist'),TY={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json'};
const sv=http.createServer((q,r)=>{let u=q.url.split('?')[0];if(u==='/')u='/index.html';const f=path.join(DIST,u);if(!f.startsWith(DIST)||!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':TY[f.split('.').pop()]||'text/plain'});r.end(fs.readFileSync(f))}).listen(8099);
(async()=>{const b=await chromium.launch();const out=require('os').tmpdir()+'/shots/';require('fs').mkdirSync(out,{recursive:true});
const run=async(name,vp,fake)=>{const c=await b.newContext({viewport:vp,deviceScaleFactor:1,hasTouch:true});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&!/ERR_|fonts/.test(m.text())&&errs.push(m.text()));
await p.addInitScript(f=>{const s={};window.__s=s;window.claude={use:async n=>!f?null:n==='user'?{id:async()=>'u1'}:{collection:c=>({limit:()=>({get:async()=>({metadata:{fromCache:false},docs:Object.values(s).map(d=>({data:()=>d}))})}),doc:i=>({set:async v=>{s[i]=JSON.parse(JSON.stringify(v))}})})}}},fake);
await p.goto('http://localhost:8099/');await p.waitForSelector('#start');await p.screenshot({path:out+name+'-home0.png'});
const over=async w=>{const r=await p.evaluate(()=>{const v=document.getElementById('view');return[document.documentElement.scrollWidth>innerWidth,v.className==='play'&&v.scrollHeight>v.clientHeight+1?v.scrollHeight-v.clientHeight:0]});if(r[0]||r[1])errs.push(w+' overflow '+r)};
for(let s=0;s<3;s++){await p.click('#start');for(let i=0;i<20;i++){await p.waitForSelector('.acts button');await over('ask');if(s===0&&i<2||await p.$('.board')&&!run[name+'f'+s]){if(i>=2)run[name+'f'+s]=1;await p.screenshot({path:out+name+`-ask${s}-${i}.png`})}
 const bs=await p.$$('.acts button');await p.waitForTimeout(260);await bs[(i*7+s)%bs.length].click();await p.waitForSelector('#next');await over('answer');if(s===0&&i<2||await p.$('.board')&&!run[name+'g'+s]){if(i>=2)run[name+'g'+s]=1;await p.screenshot({path:out+name+`-ans${s}-${i}.png`})}
 if(s===0&&i===0){const see=await p.$('#see');if(see){await see.click();await p.waitForSelector('#range[open]');await p.screenshot({path:out+name+'-range.png'});await p.click('#close')}}
 if(s===1&&i===5){await p.reload();await p.waitForSelector('#resume');await p.click('#resume');await p.waitForSelector('#next')}
 await p.waitForTimeout(360);await p.click('#next')}
 await p.waitForSelector('#done');await p.screenshot({path:out+name+`-sum${s}.png`});await p.click('#done');await p.waitForSelector('#start')}
await p.screenshot({path:out+name+'-home1.png'});await p.click('#tab-leaks');await p.waitForSelector('.map');await p.screenshot({path:out+name+'-leaks.png'});
const st=await p.evaluate(()=>[JSON.parse(localStorage['pt.sessions']).map(s=>s.items.length),Object.values(window.__s).map(s=>s.items.length)]);
console.log(name,'saved',JSON.stringify(st),'errors',[...new Set(errs)].slice(0,8))};
await Promise.all([run('iphone',{width:390,height:700},true),run('small',{width:360,height:600},false),run('desk',{width:1100,height:850},false)]);await b.close();sv.close()})().catch(e=>{console.error(e);process.exit(1)});
