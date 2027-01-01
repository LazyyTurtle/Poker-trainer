const fs=require('fs'),assert=require('assert');require('../dist/logic.js');const T=globalThis.T,D=__dirname+'/../dist/data/';
const pre=JSON.parse(fs.readFileSync(D+'preflop.json')).spots,fl=JSON.parse(fs.readFileSync(D+'flops.json')).spots,tu=JSON.parse(fs.readFileSync(D+'turns.json')).spots,mo=JSON.parse(fs.readFileSync(D+'more.json')).spots,spots=[...pre,...mo,...fl,...tu];
const key=s=>{const o=s.seat==='BB'?s.vs:s.seat;return s.turn?`turn-${o}-${s.board.slice(0,6)}`:'flop-'+(o==='BTN'?'':o+'-')+s.board},files={};const hands=s=>s.hands||(s.hands=(files[key(s)]||=JSON.parse(fs.readFileSync(D+key(s)+'.json'))).find(x=>x.id===s.id).hands);
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
// data: every hand has one number per action, frequencies add to 1, and what the solver mostly plays is (nearly) the best EV
let n=0,off=0,worst=0;for(const s of spots)for(const [h,e] of Object.entries(hands(s))){assert.equal(e[1].length,s.actions.length);assert.equal(e[2].length,s.actions.length);assert(e[2].every(Number.isFinite));assert(Math.abs(e[1].reduce((a,b)=>a+b)-1)<.03,s.id+h+e[1]);if(e[3])continue;n++;{const b=Math.max(...e[2]);assert(e[1][e[2].indexOf(b)]>=.1||b-e[2][e[1].indexOf(Math.max(...e[1]))]<=.0501,'contradiction '+s.id+h)}
 const m=e[1].indexOf(Math.max(...e[1])),gap=Math.max(...e[2])-e[2][m];if(gap>.05){off++;worst=Math.max(worst,gap)}}
console.log('hands',n,'main play worse than best by >0.05bb:',off,(off/n*100).toFixed(2)+'%','worst',worst.toFixed(2));
// flops: every opener is there, the button spots kept their ids, and a flop price never says a good hand should have cost more than the pot and bets allow
{const o=new Set(fl.map(s=>s.seat==='BB'?s.vs:s.seat));assert.deepEqual([...o].sort(),['BTN','CO','HJ','UTG']);assert.equal(new Set(spots.map(s=>s.id)).size,spots.length);
const was=JSON.parse(fs.readFileSync(__dirname+'/flop-ids.json'));for(const i of was)assert(fl.some(s=>s.id===i),'lost '+i)}
{const w=T.checkWeight(spots),t=l=>l.reduce((a,s)=>a+w(s),0),share=t(fl)/t(spots);console.log('flop share of random hands',share.toFixed(3));assert(Math.abs(share-.138)<.003)} // the progress bars measure the same mix as before
// turns: every line for every raiser, four different turn cards a flop, and never a random check hand
{for(const o of['BTN','CO','HJ','UTG'])for(const g of['barrel-'+o,'vs-barrel-BB-'+o,'probe-BB-'+o])assert(tu.some(s=>s.id.startsWith(g+'-')),g);assert(tu.every(s=>s.board.length===8&&new Set(s.board.match(/../g)).size===4));const w=T.checkWeight(spots);assert(tu.every(s=>w(s)===0))
for(const s of tu)for(const h of Object.keys(hands(s)))assert(!s.board.includes(h.slice(0,2))&&!s.board.includes(h.slice(2)),'card dealt twice '+s.id+h)}
// grading
assert.deepEqual(T.grade([1,[.95,.05],[0,-.3]],1),{good:false,loss:.3,best:0,main:0});
assert(T.grade([1,[.8,.2],[0,-.3]],1).good);assert(T.grade([1,[1,0],[0,-.04]],1).good);
// simulated player: perfect except folds the big blind too much against opens
let ses=[],now=Date.UTC(2027,0,1);const byId=Object.fromEntries(spots.map(s=>[s.id,s]));
for(let d=0;d<30;d++){const q=T.queue(spots,ses,now,rnd);assert.equal(q.length,20);assert(q.filter(x=>x.k==='r').length>=4);const items=q.map((i,j)=>{const s=byId[i.s];hands(s);let h=i.h,w=1;if(!h)({hand:h,w}=T.pickHand(s,rnd));const e=s.hands[h];let a=e[2].indexOf(Math.max(...e[2]));
 if(s.sit==='vs-open'&&s.seat==='BB'&&e[1][0]<.5&&rnd()<.5)a=0;const m=[0,0,0];s.actions.forEach((x,k)=>m[T.kindIndex(x.kind)]+=e[1][k]*100);return{s:i.s,g:T.gid(s),h,k:i.k,a,c:T.kindIndex(s.actions[a].kind),l:T.grade(e,a).loss,w,m,t:now+j*1000}});ses.push({id:'s'+now,start:now,items});now+=864e5}
const gs=Object.values(T.groups(spots,ses)).sort((a,b)=>b.cost-a.cost);
console.log(gs.slice(0,3).map(g=>[g.id,g.n,g.cost.toFixed(2),JSON.stringify(g.lean)]));
assert.equal(gs[0].id,'vs-open-BB');assert.equal(gs[0].lean.kind,0);assert(gs[0].lean.you>gs[0].lean.solver);
const p=T.plan(spots,ses,now);console.log(JSON.stringify(p));assert.equal(p.rows[0].g,'vs-open-BB');assert.equal(p.rows.filter(r=>r.test).length,2);assert.equal(p.rows.reduce((s,r)=>s+r.n,0)+p.reviews+p.random,20);
assert.equal(T.queue(spots,ses,now,rnd,'vs-open-BB').every(x=>x.s.startsWith('vs-open-BB')),true);
{const q=T.queue(spots,ses,now,rnd,'flop');assert.equal(q.length,20);assert(q.every(x=>byId[x.s].board));assert(q.every(x=>x.k!=='r'));assert.equal(new Set(q.map(x=>T.gid(byId[x.s]))).size,11);assert.equal(T.queue(spots,[],now,rnd,'flop').length,20)}
// a missed hand returns, and goes away after enough good answers
const I=(l,t)=>({s:'a',h:'AA',g:'x',l,t,w:1,m:[0,0,0],c:0});const S=(...i)=>[{id:'1',start:0,items:i}];
assert.equal(T.reviews(S(I(1,0)),1).length,1);assert.equal(T.reviews(S(I(1,0),I(0,10)),20).length,0);assert.equal(T.reviews(S(I(1,0),I(0,10)),864e5+11).length,1);assert.equal(T.reviews(S(I(1,0),I(0,1),I(0,2),I(0,3),I(0,4)),1e12).length,1); // same-day drilling doesn't clear it
{const d=864e5;assert.equal(T.reviews(S(I(1,0),I(0,1),I(0,1.1*d),I(0,4.2*d),I(0,11.3*d)),1e12).length,0);assert.equal(T.reviews(S(I(1,0),I(0,1),I(0,1.1*d),I(0,4.2*d)),1e12).length,1);
assert.equal(T.reviews(S(I(.1,0),I(0,1),I(0,1.1*d)),1e12).length,0);assert.equal(T.reviews(S(I(1,0),I(0,1),I(.3,2)),3)[0].step,0);
const Y=(h,b,w)=>assert.equal(T.handType(h,b),w,h+' on '+b);
Y('8c8d','JhTs5d',0);Y('Jc2d','JhTs5d',0);Y('8c7c','JhTs5d',1);Y('Qc9d','JhTs5d',1);Y('KcQd','JhTs5d',1);Y('AcKd','JhTs5d',1);Y('Ac2d','JhTs5d',2);Y('AhKh','Qh7h2s',1);Y('Ah3c','Kh9h4h',1);Y('AhQh','Kh9h4h',0);Y('Ac3c','Kh9h4h',2);Y('5c4c','As3d2h',0);Y('Ac4c','5d3d2h',0);Y('Kc4c','As3d2h',1);Y('8c7d','6c5s4h',0);Y('AcKd','6c6d2s',2);Y('6h2h','6c6d2s',0);Y('Ac5d','4h3s9c',1);Y('Kc2d','QhJsTd',1);Y('AcKd','QhJsTd',0);
const many=Array.from({length:12},(_,i)=>({...I(i+1,i),h:'h'+i})),o=T.reviews(S(...many),1e6).slice(0,6).map(r=>r.h);assert.deepEqual(o,['h11','h0','h10','h1','h9','h2']);assert.equal(T.reviews(S(...many),1e6).length,12)}
assert.equal(T.merge([{id:'a',start:1,items:[1]}],[{id:'a',start:1,items:[1,2]},{id:'b',start:0,items:[]}])[1].items.length,2);
// streak: Wed 30 Dec 2026, local time
{const day=(d,n=20,h=12)=>({id:'d'+d+n+h,start:0,items:Array.from({length:n},()=>({t:new Date(2026,11,d,h).getTime()}))}),W=new Date(2026,11,30,18).getTime(),st=(...d)=>T.streak(d.map(x=>typeof x==='number'?day(x):x),W);
assert.equal(st().days,0);assert.deepEqual(st().week,['off','off','today','next','next','next','next']);
assert.equal(st(28,29).days,2);assert.equal(st(28,29,30).days,3);assert.equal(st(28,29,30).today,true);
assert.equal(st(28,29,day(30,19)).days,2);                    // an unfinished session doesn't count
assert.equal(st(27,29).days,2);assert.equal(st(27,29).week[0],'saved'); // one miss forgiven
assert.deepEqual(st(20,30).week.slice(0,3),['off','off','on']);assert.equal(st(26,27).days,0);                               // Mon and Tue both missed
assert.equal(st(21,22,23,25,26,27,28,29).days,8);assert.equal(st(21,23,25,26,27,28,29).days,6); // a second miss in one week ends it
assert.equal(st(day(29,20,23),day(30,20,0)).days,2);          // either side of midnight
assert.equal(st(30).days,1);assert.equal(st(20,30).days,1);assert.equal(st(30,30).days,1);
assert.equal(T.streak([1,2].map(d=>({id:d,items:Array(20).fill({t:new Date(2027,0,d,9).getTime()})})).concat(day(31),day(30)),new Date(2027,0,2,10).getTime()).days,4)}
{const old=now-400*864e5,R=(k,l,t)=>({s:'a',h:'AA',g:'x',l,t,k,w:1,m:[0,0,0],c:0}),h=[{id:'1',start:0,items:[R('r',.4,old),R('r',0,now),R('w',9,now)]}];
assert.deepEqual(T.average(h),{n:2,per100:20});{const R=(n,l,t0)=>Array.from({length:n},(_,i)=>({...I(l(i),t0+i),k:'r'})),alt=(a,b)=>i=>i%2?a:b,v=(...x)=>T.trend(S(...x.flat()));
assert.equal(v(R(199,()=>.1,0)).verdict,'wait');assert.equal(v(R(100,alt(.3,.1),0),R(100,alt(.1,0),1000)).verdict,'better');assert.equal(v(R(100,alt(.1,0),0),R(100,alt(.3,.1),1000)).verdict,'worse');
const c=v(R(50,()=>5,0),R(100,alt(.4,0),500),R(100,alt(.41,0),1000));assert.equal(c.verdict,'close');assert.deepEqual([c.last.n,c.before.n,+c.before.per100.toFixed(6)],[100,100,20]);assert.equal(T.trend([]).verdict,'wait')}assert.equal(T.average([]).per100,null)}
// leaks: a planted leak shows about its true cost, whether or not reviews are learned, and fades once it is fixed
{const start=Date.UTC(2027,0,1),leakS=spots.filter(s=>T.gid(s)==='vs-open-BB'),P=leakS.reduce((a,s)=>a+s.prob,0),wc=h=>h.length===2?6:h[2]==='s'?4:12;
const slip=(s,e,rate,r)=>{let a=e[2].indexOf(Math.max(...e[2]));return T.gid(s)==='vs-open-BB'&&e[1][0]<.5&&r()<rate?0:a};
// true cost: every hand at its natural rate
const truth=rate=>{let c=0;for(const s of leakS){let w=0,l=0;for(const [h,e] of Object.entries(s.hands)){if(e[3])continue;const x=e[0]*wc(h);w+=x;if(e[1][0]<.5)l+=x*rate*T.grade(e,0).loss}c+=s.prob/P*l/w}return c*P/6*100};
const run=(seed0,learns)=>{let sd=seed0;const r=()=>(sd=sd*16807%2147483647)/2147483647,ses=[],out=[];for(let d=0;d<120;d++){const t=start+d*864e5,rate=d<60?.5:.05,items=T.queue(spots,ses,t,r).map((q,j)=>{const s=byId[q.s];hands(s);const p=q.h?{hand:q.h,w:1}:T.pickHand(s,r),e=s.hands[p.hand],a=q.k==='v'?(r()<learns?e[2].indexOf(Math.max(...e[2])):0):slip(s,e,rate,r);
 return{s:s.id,g:T.gid(s),h:p.hand,k:q.k,a,c:T.kindIndex(s.actions[a].kind),l:T.grade(e,a).loss,w:p.w,m:[0,0,0],t:t+j}});ses.push({id:'s'+t,start:t,items});if(d===59||d===119)out.push(T.groups(spots,ses,t+1e6)['vs-open-BB'].cost)}return out};
const avg=l=>{const R=[...Array(8)].map((_,i)=>run(101+i*997,l));return[0,1].map(k=>R.reduce((a,x)=>a+x[k],0)/R.length)},b=truth(.5),f=truth(.05);
for(const l of [.1,.9]){const [x,y]=avg(l);console.log('leak true',b.toFixed(2),'shown',x.toFixed(2),'| after fixing true',f.toFixed(2),'shown',y.toFixed(2),'| reviews learned',l);assert(Math.abs(x-b)<b*.35);assert(y<b*.35)}}
// only recent hands count, but at least 30 when there are that many; repeats never count
{const N=864e5*400,I=(k,l,d)=>({s:'open-UTG',g:'open-UTG',h:'AA',l,t:N-d*864e5,w:1,m:[0,0,100],c:2,a:1,k}),G=(...i)=>T.groups(spots,[{id:'1',start:0,items:i}],N)['open-UTG'],R=(n,...a)=>Array.from({length:n},()=>I(...a));
let g=G(...R(40,'w',1,100),...R(35,'w',0,5));assert.equal(g.n,35);assert.equal(g.cost,0);
g=G(...R(40,'w',1,100),...R(10,'r',0,5));assert.equal(g.n,30);assert.equal(g.avg.toFixed(2),'0.67');
g=G(...R(50,'v',5,1),...R(3,'w',0,1));assert.equal(g.n,3);assert.equal(g.cost,0)}
console.log('all passed');
