# Rebuild the pit-lane centre line and widths from the user's pit traces (pairs of edges per section).
import json, numpy as np
from scipy.ndimage import gaussian_filter1d
OX,OZ=-4.56,-172.45
o=json.load(open('pit_orig.json')); P=np.array(o['pit']).reshape(-1,2)-np.array([OX,OZ]); m=len(P)
t=np.gradient(P,axis=0); t/=np.hypot(t[:,0],t[:,1])[:,None]; N=np.stack([-t[:,1],t[:,0]],1)
tr=json.load(open('traces_model.json'))
F=tr['trace_pitlane']
def dens(A,step=0.3):
    out=[A[0]]
    for a,b in zip(A[:-1],A[1:]):
        k=max(1,int(np.hypot(*(b-a))/step)); out+=[a+(b-a)*j/k for j in range(1,k+1)]
    return np.array(out)
def lat_of(line,k):
    D=dens(np.array(line)); r=D-P[k]; al=r@t[k]; la=r@N[k]; ok=(abs(al)<1.0)&(abs(la)<14)
    return la[ok][np.argmin(abs(al[ok]))] if ok.any() else np.nan
def pick(typ,n): return [f['geom']['coords'] for f in F if f['props']['type']==typ and len(f['geom']['coords'])==n][0]
pairs=[(pick('pit_entry_edge',20),pick('pit_entry_edge',31)),(pick('pit_wall_face',6),pick('garage_front',2)),
       (pick('pit_exit_edge',8),pick('pit_entry_edge',11)),(pick('pit_exit_edge',49),pick('pit_exit_edge',46))]
# The garage-front trace has only 2 points and converges on the pit wall (16 m -> 11 m apart) while the traced fast lane
# stays 8-9 m off the wall; the pit building is straight and parallel to the wall, so the box has one width: the median of the traces.
BOX_W=13.4
off=np.full(m,np.nan); hw=np.full(m,np.nan); box=np.zeros(m,bool)
for pi,(a,b) in enumerate(pairs):
    for k in range(m):
        la,lb=lat_of(a,k),lat_of(b,k)
        if np.isnan(la) or np.isnan(lb): continue
        if pi==1 and 4<abs(lb-la)<20: lb=la+np.sign(lb-la)*BOX_W   # garages parallel to the (6-point) pit wall face
        w=abs(lb-la)
        if 4<w<20: off[k]=(la+lb)/2; hw[k]=w/2; box[k]|=(pi==1)
idx=np.arange(m); ok=~np.isnan(off)
print('measured points',ok.sum(),'of',m)
# ends: blend to the original line (offset 0) over the first/last measured stretch; tunnel and gaps interpolated
xo=np.concatenate([[0],idx[ok],[m-1]]); fo=np.concatenate([[0],off[ok],[0]])
offF=gaussian_filter1d(np.interp(idx,xo,fo),3)
hwF=gaussian_filter1d(np.interp(idx,np.concatenate([[0],idx[ok],[m-1]]),np.concatenate([[hw[ok][0]],hw[ok],[hw[ok][-1]]])),3)
Pn=P+N*offF[:,None]
# fast-lane line (box section only): traced line, lateral to the new centre, in the page's frame (page normal = -N)
fl=pick('fast_lane_line',2); FL=np.zeros(m)
for k in range(m):
    if box[k]:
        v=lat_of(fl,k)
        if not np.isnan(v): FL[k]=-(v-offF[k])
FL=gaussian_filter1d(FL,2)
# tunnel: between the traced portals
port=[f['geom']['coords'] for f in F if f['props']['type']=='tunnel_portal']
from scipy.spatial import cKDTree
kN=cKDTree(Pn); pk=sorted(int(np.median(kN.query(np.array(p))[1])) for p in port)
print('portal pit indices',pk)
tu=[[pk[0],pk[-1]]]
for k in (30,60,90,120,200,280,300,320,345,380,450,520,552): print(k,'off %+.2f hw %.2f FL %+.2f'%(offF[k],hwF[k],FL[k]))
f='/home/user/F1-vr/yas-marina-2026/fixes/yas-fixes.json'; d=json.load(open(f))
web=np.round(Pn+np.array([OX,OZ]),3)
d['track']['pit']=[float(v) for v in web.reshape(-1)]; d['track']['pitHW']=[round(float(v),3) for v in hwF]
d['track']['pitFL']=[round(float(v),3) for v in FL]; d['track']['pitTu']=tu
pts={f2['props']['type']:f2['geom']['coords'] for f2 in tr['trace_points'] if f2['props']['type']!='floodlight_mast'}
d['track']['pitPoints']={k:[round(v[0],2),round(v[1],2)] for k,v in pts.items()}
d['track']['_pitDoc']="Pit lane rebuilt to the user's traces: centre = midline of each traced edge pair (entry road, pit wall face / garage fronts, exit road before and after the Turn 1 tunnel), half width per point, fast-lane line from the traced line, tunnel between the traced portals. pitPoints (model coords) = traced pit entry split / pit exit merge."
json.dump(d,open(f,'w'),indent=1)
print('box width %.1f-%.1f'%(2*hwF[box].min(),2*hwF[box].max()),' roads %.1f-%.1f'%(2*hwF[~box&ok].min(),2*hwF[~box&ok].max()))
d=json.load(open(f))
d['track']['pitBoxWidthM']=round(float(np.median(2*hwF[box])),1); d['track']['pitRoadWidthM']=round(float(np.median(2*hwF[(~box)&ok])),1)
json.dump(d,open(f,'w'),indent=1); print('box median',d['track']['pitBoxWidthM'],'road median',d['track']['pitRoadWidthM'])
