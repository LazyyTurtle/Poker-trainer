"""Preflop spots outside the main game: raises to 3 bb, and a player who limps in."""
from gt import *
import sys,os
from export_pre import NAMES
get=lambda x:x.get("result",x)
def solve(cfg,secs,gap):
    call("/api/preflop/spot",cfg); t=time.time(); call("/api/preflop/solve",{"iterations":4000,"target_gap":gap})
    while True:
        time.sleep(3); s=call("/api/preflop/status")
        if s["state"]!="running": break
        if time.time()-t>secs: call("/api/preflop/stop",{}); time.sleep(3); s=call("/api/preflop/status"); break
    print(round(time.time()-t),"s",{k:s.get(k) for k in("state","iteration","gap_total","stop_reason","error")},flush=True); return s
def node(p): return get(call("/api/preflop/node",{"path":p}))
def step(p,*kinds):
    v=node(p); m=[i for i,a in enumerate(v["actions"]) if a["kind"] in kinds]; return p+[m[0]] if m else None
def folds(p,k):
    for _ in range(k): p=step(p,"fold")
    return p
def spot(id_,sit,p,seat,vs,**more):
    v=node(p); assert v["kind"]=="action" and v["actor_pos"]==seat,(id_,v.get("actor_pos"),v["kind"])
    e=get(call("/api/preflop/action-evs",{"path":p}))["evs"]; n=len(v["actions"]); S=v["strategy"]; H={}
    for h in range(169):
        ev=[e[a*169+h] for a in range(n)]
        if v["reach"][h]<.01 or any(x is None for x in ev): continue
        H[NAMES[h]]=[round(v["reach"][h],3),[round(S[a*169+h],3) for a in range(n)],[round(x,3) for x in ev]]
    return {"id":id_,"sit":sit,"seat":seat,"vs":vs,"prob":round(v["branch_probability"],6),"pot":round(v["pot"],2),"invested":[round(x,2) for x in v["invested"]],"live":v["live"],
      "actions":[{"kind":a["kind"],"to":round(a["to"],2),"freq":round(a["freq"],4)} for a in v["actions"]],"hands":H,**more}
def opens(size,out):
    c=config([1,2]); c["open_raises"]=[float(size)]; s=solve(c,900,.03); sp=[]
    for o in range(4):
        op=step(folds([],o),"raise")
        for d in range(o+1,6): sp.append(spot(f"vs-open-{P[d]}-{P[o]}-{size}bb","vs-open",folds(op,d-o-1),P[d],P[o],alt=1))
    json.dump({"gap_bb":round(s["gap_total"],4),"spots":sp},open(out,"w"),separators=(",",":")); print(len(sp),"spots")
if __name__=="__main__": opens(sys.argv[1],f"../app/data/open{sys.argv[1]}.json")
