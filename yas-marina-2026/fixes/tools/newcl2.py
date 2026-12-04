import json, numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
tr=json.load(open('traces_model.json'))
C=np.array(json.load(open('/home/user/F1-vr/yas-marina-2026/yas-marina-2026/centerline.json'))['points'])[:,[0,2]]
def dens(P,step=0.4):
    out=[P[0]]
    for a,b in zip(P[:-1],P[1:]):
        k=max(1,int(np.hypot(*(b-a))/step)); out+= [a+(b-a)*j/k for j in range(1,k+1)]
    return np.array(out)
E={'left':[], 'right':[]}
for f in tr['trace_track_edges']: E[f['props']['side']].append(dens(np.array(f['geom']['coords'])))
EL=np.vstack(E['left']); ER=np.vstack(E['right']); kL=cKDTree(EL); kR=cKDTree(ER)
# medial points: from each left point the nearest right point (and vice versa), keep plausible pairs
med=[]
for A,kB,B in ((EL,kR,ER),(ER,kL,EL)):
    d,j=kB.query(A); ok=(d>9)&(d<22); med.append((A[ok]+B[j[ok]])/2)
M=np.vstack(med); kM=cKDTree(M); print('medial pts',len(M))
def resample(Q,ds=2.0):
    seg=np.hypot(*np.diff(np.vstack([Q,Q[:1]]),axis=0).T); s=np.concatenate([[0],np.cumsum(seg)]); L=s[-1]; m=int(round(L/ds))
    ss=np.linspace(0,L,m,endpoint=False); return np.stack([np.interp(ss,s,np.append(Q[:,0],Q[0,0])),np.interp(ss,s,np.append(Q[:,1],Q[0,1]))],1),L
Q=C.copy()
for it in range(60):
    idx=kM.query_ball_point(Q,4.0)
    tgt=Q.copy(); has=np.zeros(len(Q),bool)
    for i,ii in enumerate(idx):
        if len(ii)>=3: tgt[i]=M[ii].mean(0); has[i]=True
    Q=Q+(tgt-Q)*0.5*has[:,None]
    Q=np.stack([gaussian_filter1d(Q[:,0],1.5,mode='wrap'),gaussian_filter1d(Q[:,1],1.5,mode='wrap')],1)
    Q,L=resample(Q)
print('coverage %.0f%%  length %.1f'%(100*has.mean(),L))
# half widths per side from edge sets
t=np.roll(Q,-1,0)-np.roll(Q,1,0); t/=np.hypot(t[:,0],t[:,1])[:,None]; N=np.stack([-t[:,1],t[:,0]],1)  # +N = right
dl,_=kL.query(Q); dr,_=kR.query(Q)
okw=(dl<11)&(dr<11)&(dl>3.5)&(dr>3.5)
hw=(dl+dr)/2; off=(dr-dl)/2
print('residual centre offset median %.2f p95 %.2f'%(np.median(abs(off[okw])),np.percentile(abs(off[okw]),95)))
idx=np.arange(len(Q))
def fillsm(a,ok,sig):
    xp=np.concatenate([idx[ok]-len(a),idx[ok],idx[ok]+len(a)]); v=np.interp(idx,xp,np.tile(a[ok],3)); return gaussian_filter1d(v,sig,mode='wrap')
hw=fillsm(hw,okw,5)
def rad(Q,i,k=3):
    a,b,c=Q[i-k],Q[i],Q[(i+k)%len(Q)]; A=np.hypot(*(b-a));B=np.hypot(*(c-b));Cc=np.hypot(*(c-a)); cr=abs((b-a)[0]*(c-a)[1]-(b-a)[1]*(c-a)[0]); return A*B*Cc/(2*cr+1e-9)
kQ=cKDTree(Q)
for nm,i in [('T1',133),('T5',669),('T6',1268),('T7',1301),('T8',1395),('T9',1820),('T12',2130),('T13',2183),('T14',2247)]:
    _,j=kQ.query(C[i]); r=min(rad(Q,(j+d)%len(Q)) for d in range(-15,16)); print(nm,'min R %.1f  width %.1f  moved %.1f m'%(r,2*hw[j],np.hypot(*(Q[j]-C[i]))))
# keep start/finish: rotate so Q[0] is nearest to C[0]
_,j0=kQ.query(C[0]); Q=np.roll(Q,-j0,0); hw=np.roll(hw,-j0)
np.save('newcl.npy',Q); np.save('newhw.npy',hw)
print('hw min/med/max',hw.min().round(2),np.median(hw).round(2),hw.max().round(2))
