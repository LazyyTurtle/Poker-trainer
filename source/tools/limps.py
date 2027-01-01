"""One player limps in and everyone else plays well: limps.py SEAT [secs]. The limper's hands are an assumption
(about a fifth of hands, like the loose-passive 6-max players in GTOpen's hand database); the small blind's are the solver's own."""
from extra import *
R='AKQJT98765432'
def expand(t):
    out=set()
    for x in t.split():
        if len(x)==2 and x[0]==x[1]: out.add(x)
        elif '-' in x and len(x.split('-')[0])==2:
            a,b=x.split('-'); out|={r+r for r in R[R.index(a[0]):R.index(b[0])+1]}
        elif '-' in x:
            a,b=x.split('-'); out|={a[0]+r+a[2] for r in R[R.index(a[1]):R.index(b[1])+1]}
        else: out.add(x)
    return out
LIMP=expand("77-22 A9s-A2s KTs-K6s QTs-Q8s JTs-J8s T9s-T8s 98s-97s 87s-86s 76s 65s 54s ATo-A7o KJo-KTo QJo-QTo JTo T9o")
W=lambda h:6 if len(h)==2 else 4 if h[2]=='s' else 12
def run(x,secs):
    at=P.index(x); pos=P[at:]; n=len(pos); big=[4.0 if p in('SB','BB') else 3.0 for p in pos]
    c={**config([]),"positions":pos,"posts":[{'SB':.5,'BB':1}.get(p,0) for p in pos],"limp":True,"limper_extra":1.0,"open_raises":[3.0],"open_raises_by_seat":[[b] for b in big],"max_raises":3}
    if x=='SB': c["limper_extra"]=0; c["open_raises_by_seat"]=[[3.0],[3.5]]
    call("/api/preflop/spot",c); root=node([]); kinds=[a["kind"] for a in root["actions"]]; print(x,kinds,flush=True)
    if x!='SB':
        s=[0.0]*(len(kinds)*169)
        for h in range(169): s[(kinds.index("call") if NAMES[h] in LIMP else 0)*169+h]=1.0
        call("/api/preflop/lock",{"path":[],"strategy":s})
    call("/api/preflop/solve",{"iterations":4000,"target_gap":.03}); finish(x,secs)
def finish(x,secs):
    at=P.index(x); pos=P[at:]; n=len(pos); t=time.time()
    while True:
        time.sleep(3); s=call("/api/preflop/status")
        if s["state"]!="running": break
        if time.time()-t>secs: call("/api/preflop/stop",{}); time.sleep(3); s=call("/api/preflop/status"); break
    print(round(time.time()-t),"s",{k:s.get(k) for k in("state","iteration","gap_total","stop_reason","error")},flush=True)
    sp=[]; lp=step([],"call")
    for d in range(1,n):
        p=folds(lp,d-1); q=spot(f"vs-limp-{pos[d]}-{x}","vs-limp",p,pos[d],x,alt=1)
        q["invested"]=[0]*at+q["invested"]; q["live"]=[False]*at+list(q["live"]); sp.append(q)
        print(q["id"],q["pot"],[(a["kind"],a["to"],a["freq"]) for a in q["actions"]])
    r=step(folds(lp,n-2),"raise"); v=node(r); print("limper v big blind raise",[(a["kind"],a["to"],round(a["freq"],2)) for a in v["actions"]])
    json.dump({"limper":x,"gap_bb":round(s["gap_total"] or 0,4),"spots":sp},open(f"../app/data/limp-{x}.json","w"),separators=(",",":"))
if __name__=="__main__":
    print("limper plays",round(sum(map(W,LIMP))/1326,3)); 
    for x in sys.argv[2:]: run(x,int(sys.argv[1]))
