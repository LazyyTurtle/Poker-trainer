from gt import *
def n(p): 
    v=call("/api/preflop/node",{"path":p}); return v.get("result",v)
v=n([]); print({k:(x if len(str(x))<300 else type(x).__name__+str(len(x))) for k,x in v.items()})
e=call("/api/preflop/action-evs",{"path":[]}); e=e.get("result",e); print({k:(x if len(str(x))<300 else str(x)[:200]) for k,x in e.items()})
