"""Solve button v big blind single-raised flops and write the flop decisions to app/data/flop-<cards>.json"""
from gt import *
import sys,os
from export_pre import folds,step
FLOPS="As7d2c Kh8d3s Qs7h2d Js8d3c Tc6h2s 9s5d2h Ad9h4h Kc9c4d Qh8h3c Jd7d4s 9c8c4d 7h5s4s AhKd6c KsQd5h QdJc4s JhTs5d Th9d6h 8s7c5h AcTc7c Kd7d2d 9h6h3h AsAd8h KcKh5d 8h8d3s 6c6d2s Jc9h2h".split()
def main(names,target,limit):
    p=folds([],3); p=step(p,"raise"); p=step(p,"fold"); p=step(p,"call")
    x=call("/api/preflop/export",{"path":p}); x=x.get("result",x)
    def prune(t): return ",".join(k for k in t.split(",") if float(k.split(":")[1] if ":" in k else 1)>=.04)
    S=lambda b,r="60":{"bet":b,"raise":r,"donk":""}
    ip=[S("33,75"),S("66"),S("66","")]; oop=[S("33"),S("66"),S("66","")]
    for f in names:
        t=time.time()
        call("/api/spot",{"board":f,"range_oop":prune(x["range_oop"]),"range_ip":prune(x["range_ip"]),"starting_pot":x["pot_bb"],"effective_stack":x["eff_stack_bb"],
          "rake_pct":5,"rake_cap":10,"allin_threshold":67,"add_allin":False,"max_raises":1,"oop":oop,"ip":ip,"positions":[x["oop_pos"],x["ip_pos"]]})
        tr=call("/api/status")["tree"]
        call("/api/solve",{"max_iterations":600,"target_exploit_pct":target}); time.sleep(1)
        while True:
            s=call("/api/status")
            if s.get("error"): raise SystemExit(s["error"])
            if s["state"]!="running": break
            if time.time()-t>limit: print("over limit",f,s["iteration"],s["exploit_pct"]); return
            time.sleep(1)
        get=lambda path:call("/api/node",{"path":[{"type":"action","index":i} for i in path]})
        root=get([]); chk=[i for i,a in enumerate(root["actions"]) if a["kind"]=="check"][0]
        nodes=[]
        def add(path,sit):
            v=get(path); hs={}; fr=[0]*len(v["actions"]); tot=0
            for h in v["players"][v["player"]]["hands"]:
                if h.get("strategy") is None or h["reach"]<.02: continue
                tot+=h["reach"]; fr=[a+h["reach"]*b for a,b in zip(fr,h["strategy"])]
                hs[h["combo"]]=[round(h["reach"],2),[round(z,2) for z in h["strategy"]],[round(z,2) for z in h["evs"]]]
            nodes.append({"sit":sit,"seat":["BB","BTN"][v["player"]],"pot":round(v["pot"],2),"put":v["put"],"actions":[{"kind":a["kind"],"amount":a["amount"],"label":a["label"],"freq":round(b/tot,3)} for a,b in zip(v["actions"],fr)],"hands":hs})
            return v
        c=add([chk],"cbet")
        for i,a in enumerate(c["actions"]):
            if a["kind"]!="check": add([chk,i],"vs-cbet")
        os.makedirs("../app/data",exist_ok=True)
        json.dump({"board":f,"exploit_pct":round(s["exploit_pct"],3),"iterations":s["iteration"],"check_freq":root and None,"nodes":nodes},open(f"../app/data/flop-{f}.json","w"),separators=(",",":"))
        print(f,round(time.time()-t),"s",tr["arena_mb"],"MB",s["iteration"],s["exploit_pct"],os.path.getsize(f"../app/data/flop-{f}.json"),flush=True)
if __name__=="__main__":
    a=int(sys.argv[1]); b=int(sys.argv[2]); main(FLOPS[a:b],float(sys.argv[3]),float(sys.argv[4]))
