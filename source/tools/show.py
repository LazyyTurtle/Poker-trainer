import json
d=json.load(open('../app/data/preflop.json'))
for s in d['spots']: print(s['id'],s['prob'],s['pot'],len(s['hands']),' '.join(f"{a['kind']}:{a['to']}:{a['freq']}" for a in s['actions']))
b={s['id']:s for s in d['spots']}
for i,h in [('open-UTG','72o'),('open-UTG','AA'),('open-BTN','K5s'),('open-BTN','J5o'),('vs-open-BB-BTN','72o'),('vs-open-BB-BTN','K7s'),('vs-open-BB-BTN','98s'),('vs-open-BB-BTN','AA'),('vs-3bet-CO-BTN','A5s'),('vs-3bet-CO-BTN','QQ'),('vs-4bet-BB-BTN','A5s')]:
    print(i,h,b[i]['hands'].get(h) if i in b else '-')
