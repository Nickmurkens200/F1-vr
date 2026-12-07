# Track half-width from the user's traced edges; untraced gaps interpolated linearly between the traced widths at their ends.
import json,numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
tr=json.load(open('traces_model.json'))
def dens(P,step=0.4):
    out=[P[0]]
    for a,b in zip(P[:-1],P[1:]):
        k=max(1,int(np.hypot(*(b-a))/step)); out+= [a+(b-a)*j/k for j in range(1,k+1)]
    return np.array(out)
E={'left':[], 'right':[]}
for f in tr['trace_track_edges']: E[f['props']['side']].append(dens(np.array(f['geom']['coords'])))
kL=cKDTree(np.vstack(E['left'])); kR=cKDTree(np.vstack(E['right']))
Q=np.load('newcl.npy'); old=np.load('newhw_before_gapfix.npy'); n=len(Q)
dl,_=kL.query(Q); dr,_=kR.query(Q)
ok=(dl>3.5)&(dr>3.5)&(dl<10.5)&(dr<10.5)&(abs(dl-dr)<1.5)   # both edges found right beside the centre line
ok&=np.roll(ok,1)&np.roll(ok,-1)&np.roll(ok,2)&np.roll(ok,-2)  # drop the last samples at the end of a traced edge
meas=(dl+dr)/2; idx=np.arange(n)
xp=np.concatenate([idx[ok]-n,idx[ok],idx[ok]+n]); new=gaussian_filter1d(np.interp(idx,xp,np.tile(meas[ok],3)),2,mode='wrap')
d=abs(2*new[ok]-2*meas[ok]); print('traced coverage %.0f%%, model vs traced width: median %.2f m, p95 %.2f m'%(100*ok.mean(),np.median(d),np.percentile(d,95)))
g=~ok; starts=np.where(g&~np.roll(g,1))[0]
for s in starts:
    e=s
    while g[e%n]: e+=1
    if e-s>5: print('gap %d-%d (%d m): was %.1f-%.1f m wide -> %.1f-%.1f m'%(s,e,2*(e-s),2*old[s:e].min(),2*old[s:e].max(),2*new[s:e].min(),2*new[s:e].max()))
print('width min/median/max %.1f %.1f %.1f'%(2*new.min(),2*np.median(new),2*new.max()))
np.save('newhw.npy',new)
