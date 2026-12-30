import sys,time
from gt import *
nc=json.loads(sys.argv[1]); secs=float(sys.argv[2])
print(call("/api/preflop/spot",config(nc)))
t=time.time(); call("/api/preflop/solve",{"iterations":4000,"target_gap":0.03})
while time.time()-t<secs:
    time.sleep(5); s=call("/api/preflop/status")
    print(round(time.time()-t),{k:s.get(k) for k in("state","iteration","gap_total","stop_reason","error")},flush=True)
    if s["state"]!="running": break
