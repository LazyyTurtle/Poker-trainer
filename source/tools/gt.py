import json,time,urllib.request,urllib.error
BASE="http://127.0.0.1:3737"
def call(path,body=None,timeout=600):
    d=None if body is None else json.dumps(body).encode()
    r=urllib.request.Request(BASE+path,data=d,headers={"content-type":"application/json"})
    try:
        with urllib.request.urlopen(r,timeout=timeout) as f: t=f.read().decode()
    except urllib.error.HTTPError as e: raise RuntimeError(f"{path} {e.code} {e.read().decode()[:400]}")
    return json.loads(t) if t else None
P=["UTG","HJ","CO","BTN","SB","BB"]
def config(nocold):
    return {"positions":P,"stack":100,"posts":[0,0,0,0,.5,1],"open_raises":[2.5],"open_raises_by_seat":[[],[],[],[],[3.0],[]],
    "raise_mults":[3.0],"raise_mults_oop":[4.0],"fourbet_mults":[2.3],"fourbet_mults_oop":[2.4],"max_raises":4,"allin_threshold":.35,
    "rake_pct":5,"rake_cap":10,"no_flop_no_drop":True,"rake_threebet":True,"realization":"leafnet","leaf_net":"v4","leaf_net_3p":"v1","card_removal":True,
    "no_cold_call_seats":nocold}
