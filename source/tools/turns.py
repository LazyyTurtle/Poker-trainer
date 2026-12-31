"""Solve turn spots: turn-<seat>-<flop>.json, a few turn cards for each flop. `python3 turns.py <folder>` solves what the folder lacks.
Lines: barrel = the opener made the flop bet the solver prefers (33% or 75%), was called, and is checked to on the turn; vs-barrel = the big blind faces that second bet;
probe = both checked the flop and the big blind acts first on the turn. Target 0.2% of the pot: the big blind's rare raises need it."""
from flops_bb import *
N=6   # flops per opener
T="23456789TJQKA"
def turns(f):
    # four different turns: a card over the board (or an ace), a low blank, a card that pairs the board, one that brings a flush draw or a third suited card
    c=[f[i:i+2] for i in(0,2,4)]; r=[x[0] for x in c]; s=[x[1] for x in c]; out=[]
    def put(x):
        if x not in c and x not in out and all(x[0]!=y[0] for y in out): out.append(x)
    top=max(T.index(x) for x in r); off=min("shdc",key=lambda z:(s.count(z),"shdc".index(z))); main=max("shdc",key=lambda z:(s.count(z),-"shdc".index(z)))
    for x in reversed(T):
        if x not in r and (T.index(x)>top or top==12): put(x+off); break
    for x in T:
        if x not in r and x+off not in c: put(x+off); break
    mid=sorted(r,key=T.index)[1]; put(mid+next(z for z in "shdc" if mid+z not in c))
    for x in "T9J876Q5":
        if x not in r and x+main not in c and all(x!=y[0] for y in out): put(x+main); break
    return out
def node(path):
    p=[{"type":"card","card":x} if isinstance(x,str) else {"type":"action","index":x} for x in path]
    v=call("/api/node",{"path":p}); w={h["combo"]:h["evs"] for h in call("/api/exploit",{"path":p,"exploiter":v["player"]})["hands"]}
    hs={}; fr=[0]*len(v["actions"]); tot=0
    for h in v["players"][v["player"]]["hands"]:
        if h.get("strategy") is None or h["reach"]<.02: continue
        tot+=h["reach"]; fr=[a+h["reach"]*b for a,b in zip(fr,h["strategy"])]
        hs[h["combo"]]=[round(h["reach"],2),[round(z,2) for z in h["strategy"]],[round(z,2) for z in w[h["combo"]]]]
    return v,{"pot":round(v["pot"],2),"put":v["put"],"actions":[{"kind":a["kind"],"amount":a["amount"],"label":a["label"],"freq":round(b/tot,3)} for a,b in zip(v["actions"],fr)],"hands":hs}
if __name__=="__main__":
    d=sys.argv[1].rstrip("/")+"/"; os.makedirs(d,exist_ok=True)
    for i in range(N):
        for seat,b in BOARDS.items():
            b=b.split(); f=b[i*len(b)//N]; o=d+f"turn-{seat}-{f}.json"
            if os.path.exists(o): continue
            q=solve(seat,f,None,.2,600); nodes=[]; c=[a["freq"] for a in q["nodes"][0]["actions"]]; k=1 if c[1]>=c[2] else 2; assert c[k]>.1 and c[0]>.1,(f,c); lead=[a["amount"] for a in q["nodes"][0]["actions"]][k]
            for t in turns(f):
                for sit,line,at in(("barrel",[0,k,1],[0]),("vs-barrel",[0,k,1],[0,1]),("probe",[0,0],[])):
                    v,n=node(line+[t]+at); assert v["player"]==(1 if sit=="barrel" else 0),(sit,v["player"])
                    nodes.append({"sit":sit,"seat":seat if sit=="barrel" else "BB","turn":t,**n})
            json.dump({"flop":f,"vs":seat,"flop_bet":round(lead,2),"flop_choice":k,"exploit_pct":q["exploit_pct"],"flop_nodes":[[a["freq"] for a in n["actions"]] for n in q["nodes"]],"nodes":nodes},open(o,"w"),separators=(",",":"))
