"""Collect the page and the solver data into dist/, ready to publish."""
import json,glob,os,shutil
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); A=R+'/app/'; D=R+'/dist/'
shutil.rmtree(D,ignore_errors=True); os.makedirs(D+'data')
for f in('index.html','style.css','logic.js','hands.js','app.js','data/preflop.json'): shutil.copy(A+f,D+f)
pre={s['id']:s for s in json.load(open(A+'data/preflop.json'))['spots']}
def srp(seat):
    # how often this seat opens and only the big blind calls
    bb=pre['vs-open-BB-'+seat]; return bb['prob']*[a['freq'] for a in bb['actions'] if a['kind']=='call'][0]
def flag(hands):
    # Where the solver's frequencies and values disagree it has not settled yet: show the hand in the grid, never deal it.
    n=0
    for e in hands.values():
        b=max(e[2]); main=e[1].index(max(e[1]))
        if e[0]<.05 or (e[1][e[2].index(b)]<.1 and b-e[2][main]>.05) or b-e[2][main]>.1 or any(f>=.1 and b-v>.15 for f,v in zip(e[1],e[2])): e.append(1); n+=1
    return n
P=json.load(open(A+'data/preflop.json')); c=[(flag(s['hands']),len(s['hands'])) for s in P['spots']]
json.dump(P,open(D+'data/preflop.json','w'),separators=(",",":")); print('preflop hands held back',sum(x for x,_ in c),'of',sum(y for _,y in c),'fewest left in a spot',min(y-x for x,y in c))
# Limped pots and bigger raises: new ids and groups, so nothing saved changes. "more" keeps them out of the random check hands.
# How often: a player limps in about 8% of the time it is folded to them, and about 1 raise in 3 is near 3 bb and 1 in 10 near 4 bb (typical small-stakes tables).
LIMPS,SIZES=.08,{3:.33,4:.1}; more=[]
for z,share in SIZES.items():
    for s in json.load(open(A+f'data/open{z}.json'))['spots']:
        o=s['vs']; big=pre[f"vs-open-{s['seat']}-{o}"]
        s.update(id=f"vs-big-{s['seat']}-{o}-{z}",sit='vs-big',size=z,prob=round(big['prob']*share,6)); more.append(s)
for o in('UTG','HJ','CO','BTN','SB'):
    L=json.load(open(A+f'data/limp-{o}.json'))['spots']; first=max(s['prob'] for s in L)   # the next player always acts after a limp
    for s in L: s['prob']=round(pre['open-'+o]['prob']*LIMPS*s['prob']/first,6); more.append(s)
for s in more:
    s.pop('alt',None); s['more']=1; held=flag(s['hands']); print(s['id'],s['prob'],len(s['hands'])-held,'hands,',held,'held back'); assert len(s['hands'])-held>=60
json.dump({"spots":more},open(D+'data/more.json','w'),separators=(",",":"))
files=sorted(glob.glob(A+'data/flop-*.json')); spots=[]
boards={}
for f in files: k=json.load(open(f)).get('vs','BTN'); boards[k]=boards.get(k,0)+1
for f in files:
    d=json.load(open(f)); o=d.get('vs','BTN'); at='' if o=='BTN' else o+'-'; out=[]; cb=d['nodes'][0]
    for i,n in enumerate(d['nodes']):
        bets=[a for a in cb['actions'] if a['kind']!='check']
        p=srp(o)/boards[o]*(1 if n['sit']=='cbet' else bets[i-1]['freq'])
        # button spots keep the ids they always had, so saved results still match
        id_=f"{n['sit']}-{n['seat']}-{at if n['seat']=='BB' else ''}{d['board']}"+(f"-{i}" if i else "")
        spots.append({"id":id_,"sit":n['sit'],"seat":n['seat'],"vs":o if n['seat']=='BB' else 'BB',"board":d['board'],"prob":round(p,6),"pot":n['pot'],"bet":round(n['put'][1]-n['put'][0],2),
          "actions":[{"kind":a['kind'],"amount":round(a['amount'],2),"freq":a['freq']} for a in n['actions']]})
        out.append({"id":id_,"hands":n['hands']})
    held=[x+flag(q['hands']) for x,q in zip([0]*len(out),out)]; low=min(len(q['hands'])-h for q,h in zip(out,held)); assert low>=60,(f,low)
    json.dump(out,open(D+f"data/flop-{at}{d['board']}.json",'w'),separators=(",",":"))
json.dump({"spots":spots},open(D+'data/flops.json','w'),separators=(",",":"))
tf=sorted(glob.glob(A+'data/turn-*.json')); per={}; turns=[]
for f in tf: k=json.load(open(f))['vs']; per[k]=per.get(k,0)+1
for f in tf:
    d=json.load(open(f)); o=d['vs']; out=[]; k=d['flop_choice']; cb,vs=d['flop_nodes'][0],d['flop_nodes'][k]; cards=len({n['turn'] for n in d['nodes']}); start=srp(o)/per[o]/cards
    for n in d['nodes']:
        p=start*(cb[0] if n['sit']=='probe' else cb[k]*vs[1])
        if n['sit']=='vs-barrel': p*=[b['freq'] for a in d['nodes'] if a['sit']=='barrel' and a['turn']==n['turn'] for b in a['actions'] if b['kind']!='check'][0]
        id_=f"{n['sit']}-{n['seat']}-{o+'-' if n['seat']=='BB' else ''}{d['flop']}{n['turn']}"
        held=flag(n['hands']); assert len(n['hands'])-held>=60,(id_,len(n['hands']),held)
        turns.append({"id":id_,"sit":n['sit'],"seat":n['seat'],"vs":o if n['seat']=='BB' else 'BB',"board":d['flop']+n['turn'],"turn":1,"lead":0 if n['sit']=='probe' else d['flop_bet'],"prob":round(p,7),"pot":n['pot'],
          "bet":round(abs(n['put'][1]-n['put'][0]),2),"actions":[{"kind":a['kind'],"amount":round(a['amount'],2),"freq":a['freq']} for a in n['actions']]})
        out.append({"id":id_,"hands":n['hands']})
    json.dump(out,open(D+'data/'+os.path.basename(f),'w'),separators=(",",":"))
json.dump({"spots":turns},open(D+'data/turns.json','w'),separators=(",",":")); print(per,'flops with turns',len(turns),'turn spots')
tour=[]; stacks=sorted(glob.glob(A+'data/mtt-*.json'))
for f in stacks:
    d=json.load(open(f))
    for s in d['spots']:
        held=flag(s['hands'])
        if len(s['hands'])-held<20 or s['prob']<.0005: continue          # too rare or too unsettled to practise
        s['invested']=[round(x-.125,2) for x in s['invested']]             # the ante is already in the pot, not part of a bet
        s['prob']=round(s['prob']/len(stacks),7); tour.append(s)
json.dump({"spots":tour},open(D+'data/mtt.json','w'),separators=(",",":")); print(len(stacks),'stack sizes',len(tour),'tournament spots')
print(boards,len(spots),'flop spots',sum(os.path.getsize(x) for x in glob.glob(D+'data/*'))//1024,'KB')
