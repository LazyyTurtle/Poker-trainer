"""Short-stack tournament preflop: 8 players, 0.125 bb ante each, no rake, chips only (no payout pressure)."""
from gt import *
import sys
P8=["UTG","UTG1","LJ","HJ","CO","BTN","SB","BB"]
def cfg(stack,raises=True):
    # 10 bb: all-in or fold. Deeper: also a small raise. Only the big blind calls a small raise.
    return {"positions":P8,"stack":stack,"posts":[0]*6+[.5,1],"ante":.125,"open_raises":[2.0] if raises else [stack],"open_raises_by_seat":[[] for _ in range(6)]+[[2.5] if raises else [],[]],
      "raise_mults":[3.0],"max_raises":2 if raises else 1,"add_allin":True,"allin_threshold":.2 if raises else .1,"rake_pct":0,"rake_cap":0,"no_flop_no_drop":True,
      "realization":"leafnet","leaf_net":"v4","leaf_net_3p":"v1","card_removal":True,"no_cold_call_seats":[0,1,2,3,4,5,6]}
def run(stack,raises,secs,gap=.01):
    r=call("/api/preflop/spot",cfg(stack,raises)); t=time.time(); call("/api/preflop/solve",{"iterations":6000,"target_gap":gap})
    while True:
        time.sleep(2); s=call("/api/preflop/status")
        if s["state"]!="running" or time.time()-t>secs: break
    if s["state"]=="running": call("/api/preflop/stop",{})
    print(stack,"bb",{k:v for k,v in r.items() if not isinstance(v,(list,dict))} if isinstance(r,dict) else r,round(time.time()-t),"s",{k:s.get(k) for k in("state","iteration","gap_total","stop_reason","error")},flush=True); return s
def export(stack,raises):
    """Every decision with at most one other player in the pot: opening, facing a small raise or an all-in, and the opener facing a re-raise all-in."""
    from export_pre import NAMES
    get=lambda x:x.get("result",x); out=[]
    node=lambda p:get(call("/api/preflop/node",{"path":p}))
    def step(p,*kinds):
        v=node(p); m=[i for i,a in enumerate(v["actions"]) if a["kind"] in kinds]; return p+[m[0]] if m else None
    def add(sit,p,seat,vs=None):
        v=node(p); assert v["kind"]=="action" and v["actor_pos"]==seat,(sit,seat,vs,v.get("actor_pos"))
        e=get(call("/api/preflop/action-evs",{"path":p}))["evs"]; n=len(v["actions"]); S=v["strategy"]; H={}
        for h in range(169):
            ev=[e[a*169+h] for a in range(n)]
            if v["reach"][h]<.01 or any(x is None for x in ev): continue
            H[NAMES[h]]=[round(v["reach"][h],3),[round(S[a*169+h],3) for a in range(n)],[round(x,3) for x in ev]]
        if not H or v["branch_probability"]<1e-5: return
        out.append({"id":f"m{stack}-{sit}-{seat}"+(f"-{vs}" if vs else ""),"sit":sit,"seat":seat,"vs":vs,"stack":stack,"prob":round(v["branch_probability"],6),"pot":round(v["pot"],2),"invested":[round(x,3) for x in v["invested"]],"live":v["live"],
          "actions":[{"kind":"raise" if a["kind"]=="jam" else a["kind"],"to":round(a["to"],2),"freq":round(a["freq"],4)} for a in v["actions"]],"hands":H})
    def folds(p,k):
        for _ in range(k): p=step(p,"fold")
        return p
    for o in range(7):
        base=folds([],o); add("open",base,P8[o])
        for how,sit in((("raise",),"vs-open"),(("jam",),"vs-jam")):
            op=step(base,*how)
            if not op: continue
            for d in range(o+1,8):
                q=folds(op,d-o-1); add(sit,q,P8[d],P8[o])
                rj=step(q,"jam") if sit=="vs-open" else None
                if rj: add("vs-rejam",folds(rj,7-d),P8[o],P8[d])
    return out
if __name__=="__main__":
    for stack in map(int,sys.argv[2:]):
        s=run(stack,stack>10,400,.01); sp=export(stack,stack>10)
        json.dump({"stack":stack,"gap_bb":round(s["gap_total"],4),"iterations":s["iteration"],"spots":sp},open(f"{sys.argv[1]}/mtt-{stack}.json","w"),separators=(",",":")); print(stack,len(sp),"spots",flush=True)
