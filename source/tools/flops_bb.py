"""Solve big blind v an opener on single-raised flops. Files: flop-<cards>.json for the button, flop-<seat>-<cards>.json for the others.
Ranges come straight from app/data/preflop.json, so no preflop solve is needed. `python3 flops_bb.py <folder>` solves what the folder lacks.
Values come from /api/exploit: what each action is worth when the player follows it up as well as possible. /api/node instead assumes
the solver's own follow-up, which is untrained after plays it never makes, and overstated some mistakes by several bb."""
from gt import *
import sys,os,re
A=os.path.dirname(os.path.abspath(__file__))+'/../app/data/'
BOARDS={"BTN":" ".join(sorted(f[5:11] for f in os.listdir(A) if re.fullmatch(r"flop-\w{6}\.json",f))),"CO":"Ac8d3h Kd9s4c Qc6s2h Jc7h3s Th8c4d 8d6s2c AhJd5c KcTh6s Ts9c5h Qs9s3d 7c7h2s Jh5h2h","HJ":"As9h5c Kc6h2d QhTd4s Jd8s6c Tc5d3h 9h7c3d AdQs8c KhJc3c 9d8h6d Ts6s2h QcQd7s 8s5s3s","UTG":"Ah5s2d Ks7c4h Qd8c5s JsTc2d Th7d2s 8c4h2s AcKh9d KdQc8s Jc9d7h Ad7d3c TdTs6c Kh9h2h"}
PRE={s["id"]:s for s in json.load(open(A+"preflop.json"))["spots"]}
def rng(spot,kind):
    s=PRE[spot]; k=[i for i,a in enumerate(s["actions"]) if a["kind"]==kind][0]
    return ",".join(f"{h}:{e[1][k]:.3f}" for h,e in s["hands"].items() if e[0]*e[1][k]>=.04)
def solve(seat,f,out,target=.5,limit=400):
    t=time.time(); S=lambda b,r="60":{"bet":b,"raise":r,"donk":""}
    call("/api/spot",{"board":f,"range_oop":rng(f"vs-open-BB-{seat}","call"),"range_ip":rng(f"open-{seat}","raise"),"starting_pot":5.5,"effective_stack":97.5,"rake_pct":5,"rake_cap":10,
      "allin_threshold":67,"add_allin":False,"max_raises":1,"ip":[S("33,75"),S("66"),S("66","")],"oop":[S("33"),S("66"),S("66","")],"positions":["BB",seat]})
    call("/api/solve",{"max_iterations":600,"target_exploit_pct":target}); time.sleep(1)
    while True:
        s=call("/api/status")
        if s.get("error"): raise SystemExit(s["error"])
        if s["state"]!="running": break
        if time.time()-t>limit: raise SystemExit(f"over limit {f} {s['exploit_pct']}")
        time.sleep(1)
    get=lambda path:call("/api/node",{"path":[{"type":"action","index":i} for i in path]})
    root=get([]); chk=[i for i,a in enumerate(root["actions"]) if a["kind"]=="check"][0]; nodes=[]
    def add(path,sit):
        v=get(path); hs={}; worth={h["combo"]:h["evs"] for h in call("/api/exploit",{"path":[{"type":"action","index":i} for i in path],"exploiter":v["player"]})["hands"]}; fr=[0]*len(v["actions"]); tot=0
        for h in v["players"][v["player"]]["hands"]:
            if h.get("strategy") is None or h["reach"]<.02: continue
            tot+=h["reach"]; fr=[a+h["reach"]*b for a,b in zip(fr,h["strategy"])]
            hs[h["combo"]]=[round(h["reach"],2),[round(z,2) for z in h["strategy"]],[round(z,2) for z in worth[h["combo"]]]]
        nodes.append({"sit":sit,"seat":["BB",seat][v["player"]],"pot":round(v["pot"],2),"put":v["put"],"actions":[{"kind":a["kind"],"amount":a["amount"],"label":a["label"],"freq":round(b/tot,3)} for a,b in zip(v["actions"],fr)],"hands":hs}); return v
    c=add([chk],"cbet")
    for i,a in enumerate(c["actions"]):
        if a["kind"]!="check": add([chk,i],"vs-cbet")
    d={"board":f,"vs":seat,"exploit_pct":round(s["exploit_pct"],3),"iterations":s["iteration"],"nodes":nodes}
    if out: json.dump(d,open(out,"w"),separators=(",",":"))
    print(seat,f,round(time.time()-t),"s",s["iteration"],round(s["exploit_pct"],3),[[a["freq"] for a in n["actions"]] for n in nodes],flush=True); return d
if __name__=="__main__":
    d=sys.argv[1].rstrip("/")+"/"; os.makedirs(d,exist_ok=True)
    for i in range(25):
        for seat,b in BOARDS.items():
            if i<len(b.split()):
                f=b.split()[i]; o=d+("flop-" if seat=="BTN" else f"flop-{seat}-")+f+".json"
                if not os.path.exists(o): solve(seat,f,o)
