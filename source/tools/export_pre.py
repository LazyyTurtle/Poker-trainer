"""Write every heads-up-relevant preflop decision of the solved 6-max game to app/data/preflop.json"""
from gt import *
import os
R="23456789TJQKA"
def cname(i):
    r,c=divmod(i,13)
    return R[r]+R[c]+("s" if r>c else "" if r==c else "o") if r>=c else R[c]+R[r]+"o"
NAMES=[cname(i) for i in range(169)]
combos=lambda n:6 if len(n)==2 else 4 if n[2]=="s" else 12
def node(p):
    v=call("/api/preflop/node",{"path":p}); return v.get("result",v)
def step(p,kind):
    v=node(p); m=[i for i,a in enumerate(v["actions"]) if a["kind"]==kind]
    return p+[m[0]] if m else None
spots=[]
def add(sit,p,actor,vs=None):
    v=node(p)
    if v["kind"]!="action" or v["actor_pos"]!=actor: raise SystemExit(f"unexpected node {sit} {actor} {vs} {v.get('actor_pos')} {v['kind']}")
    e=call("/api/preflop/action-evs",{"path":p}); e=e.get("result",e)["evs"]
    n=len(v["actions"]); S=v["strategy"]
    hands={}
    for h in range(169):
        if v["reach"][h]<0.01: continue
        evs=[e[a*169+h] for a in range(n)]
        if any(x is None for x in evs): continue
        hands[NAMES[h]]=[round(v["reach"][h],3),[round(S[a*169+h],3) for a in range(n)],[round(x,3) for x in evs]]
    spots.append({"id":f"{sit}-{actor}"+(f"-{vs}" if vs else ""),"sit":sit,"seat":actor,"vs":vs,"prob":round(v["branch_probability"],5),
      "pot":round(v["pot"],2),"invested":[round(x,2) for x in v["invested"]],"live":v["live"],
      "actions":[{"kind":a["kind"],"to":round(a["to"],2),"freq":round(a["freq"],4)} for a in v["actions"]],"hands":hands})
def folds(p,k):
    for _ in range(k): p=step(p,"fold")
    return p
if __name__=="__main__":
    st=call("/api/preflop/status")
    for o in range(5):
        base=folds([],o); add("open",base,P[o])
        op=step(base,"raise")
        for d in range(o+1,6):
            q=folds(op,d-o-1); add("vs-open",q,P[d],P[o])
            tb=step(q,"raise")
            if not tb: continue
            q=folds(tb,5-d); add("vs-3bet",q,P[o],P[d])
            fb=step(q,"raise") or step(q,"allin")
            if not fb: continue
            add("vs-4bet",fb,P[d],P[o])
    out={"game":"6-max cash, 100 bb, open 2.5 bb (small blind 3), GGPoker 0.01/0.02 rake: 5% capped at 10 bb, pots that end before the flop raked only after a 3-bet; hijack and cutoff raise or fold against an open",
     "solver":"GTOpen "+call("/api/version")["version"],"iterations":st["iteration"],"gap_bb":round(st["gap_total"],4),"spots":spots}
    os.makedirs("../app/data",exist_ok=True)
    json.dump(out,open("../app/data/preflop.json","w"),separators=(",",":"))
    print(len(spots),os.path.getsize("../app/data/preflop.json"),out["iterations"],out["gap_bb"])
