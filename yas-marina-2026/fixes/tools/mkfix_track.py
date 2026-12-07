import json, numpy as np
from scipy.spatial import cKDTree
tr=json.load(open('traces_model.json'))
Q=np.load('newcl.npy'); hw=np.load('newhw.npy'); n=len(Q)
seg=np.hypot(*np.diff(np.vstack([Q,Q[:1]]),axis=0).T); S=np.concatenate([[0],np.cumsum(seg)])[:-1]; L=S[-1]+seg[-1]
t=np.roll(Q,-1,0)-np.roll(Q,1,0); t/=np.hypot(t[:,0],t[:,1])[:,None]; N=np.stack([-t[:,1],t[:,0]],1)
kQ=cKDTree(Q)
OX,OZ=-4.56,-172.45
edge=[]; env=[]
for f in tr['trace_kerbs']:
    p=f['props']; P=np.array(f['geom']['coords'])
    _,j=kQ.query(P); la=np.einsum('ij,ij->i',P-Q[j],N[j])
    side=np.sign(np.median(la)); off=np.median(abs(la))-np.median(hw[j])
    js=np.unique(j)
    # handle wrap: if spans across 0
    if js.max()-js.min()>n/2: jj=np.where(j>n/2,j-n,j)
    else: jj=j
    a,b=jj.min(),jj.max()
    rec=dict(a_m=round(float(S[a%n] if a>=0 else S[a%n]-L),1), b_m=round(float(S[b%n] if b>=0 else S[b%n]-L),1), side=int(side), offset=round(float(off),2), type=p['type'], colour=p['colour'], len=round(float(np.hypot(*np.diff(P,axis=0).T).sum()),1), note=p.get('note'))
    if p['colour']=='red_white' and p['type']=='flat' and -1.0<off<2.6 and rec['len']>5: edge.append(rec)
    else: env.append(rec)
edge.sort(key=lambda r:r['a_m'])
print('edge kerbs',len(edge),' other kerbs',len(env))
for r in env: print('  env',r)
kerbs=[[e['a_m'],e['b_m'], -e['side'], 0] for e in edge]   # page side: +1 = left (= -N), -1 = right
web=np.round(Q+np.array([OX,OZ]),3)
out=dict(_doc="Track rebuilt to the user's QGIS traces (2026-12): centre line = midline of the traced asphalt edges (outer edge of the white lines), half width per point. Web-app coordinates (model + origin_offset). Kerbs = traced red/white flat kerbs along the track edge, [from m, to m, side (+1 left, -1 right), alt].",
  p=[float(v) for v in web.reshape(-1)], hw=[round(float(v),2) for v in hw], W=round(float(np.median(hw)),2), kerbs=kerbs, length_m=round(float(L),1))
f='/home/user/F1-vr/yas-marina-2026/fixes/yas-fixes.json'; d=json.load(open(f)); old=d.get('track',{}); out.update({k:v for k,v in old.items() if k.startswith('pit') or k=='_pitDoc'}); d['track']=out;   # keep the traced pit lane (mkpit.py)
 json.dump(d,open(f,'w'),indent=1)
json.dump(dict(edge=edge,env=env),open('kerbs_split.json','w'),indent=1)
print('W',out['W'],'L',out['length_m'],'pts',n)
