# Build geometry for the traced environment (run-off surfaces, off-edge kerbs, barriers, floodlight masts).
# Output: /home/user/F1-vr/yas-marina-2026/fixes/yas-traced-env.json, web-app coords (model + origin offset).
# Vertices are [x, z, h]; the page sets y = ySurf(x, z) + h.
import json, numpy as np, math
from shapely.geometry import Polygon, LineString, MultiPolygon, box, Point
from shapely.ops import unary_union, triangulate
from shapely import make_valid, constrained_delaunay_triangles
from scipy.spatial import cKDTree
OX,OZ=-4.56,-172.45
tr=json.load(open('traces_model.json'))
Q=np.load('newcl.npy'); hw=np.load('newhw.npy'); n=len(Q); kQ=cKDTree(Q)
t=np.roll(Q,-1,0)-np.roll(Q,1,0); t/=np.hypot(t[:,0],t[:,1])[:,None]; Nr=np.stack([-t[:,1],t[:,0]],1)
# track asphalt polygon (centre +- hw), closed ring as two edges
Lft=Q-Nr*hw[:,None]; Rgt=Q+Nr*hw[:,None]
track=Polygon(np.vstack([Rgt,Lft[::-1]])) if False else None
segs=[Polygon([Lft[i],Lft[(i+1)%n],Rgt[(i+1)%n],Rgt[i]]).buffer(0) for i in range(n)]
track=unary_union(segs).buffer(0.05)
print('track area %.0f'%track.area)
def polys(f):
    g=f['geom']; rings=[g['coords']] if g['type']=='Polygon' else g['coords']
    return [make_valid(Polygon(r[0],r[1:])) for r in rings]
PRI=['blue_stripes','blue','sand_paving','gravel','grey','paving','old_tarmac','grass']
LAYER={'blue_stripes':'Env_YasBlueRunoff','blue':'Env_YasBlueRunoff','sand_paving':'Env_SandPaving','gravel':'Env_Gravel','grey':'Env_GreyRunoff','paving':'Env_GreyRunoff','old_tarmac':'Env_AltTrackAsphalt','grass':'Env_Grass'}
by={k:[] for k in PRI}
for f in tr['trace_runoff']: by[f['props']['type']]+=polys(f)
# per-type geometry, overlaps resolved by priority, kept off the asphalt
G={}; taken=track
for k in PRI:
    if not by[k]: continue
    g=unary_union([p for p in by[k] if not p.is_empty]).difference(taken); taken=unary_union([taken,g]); G[k]=g
# close gaps between neighbouring traced polygons (unsnapped edges): gaps up to ~5 m wide go to the type that borders them most
U=unary_union(list(G.values()))
gaps=U.buffer(2.5,join_style=2).buffer(-2.5,join_style=2).difference(U).difference(track)
filled=0
for gp in (gaps.geoms if hasattr(gaps,'geoms') else [gaps]):
    if gp.area<0.05: continue
    best=max(G, key=lambda k: G[k].buffer(0.3).intersection(gp).area)
    G[best]=G[best].union(gp); filled+=gp.area
print('gap fill %.0f m2'%filled)
taken=track; zone=[]
out={'surfaces':{}, 'zones':[]}
def tri_cells(geom, cell):
    tris=[]
    minx,minz,maxx,maxz=geom.bounds
    for x0 in np.arange(math.floor(minx/cell)*cell, maxx, cell):
        for z0 in np.arange(math.floor(minz/cell)*cell, maxz, cell):
            c=box(x0,z0,x0+cell,z0+cell)
            if not c.intersects(geom): continue
            p=c.intersection(geom)
            for q in (p.geoms if hasattr(p,'geoms') else [p]):
                if q.geom_type!='Polygon' or q.area<0.02: continue
                for tt in constrained_delaunay_triangles(q).geoms:
                    tris.append(np.array(tt.exterior.coords)[:3])
    return tris
for k in PRI:
    if not by[k]: continue
    g=G[k]
    lay=LAYER[k]; d=out['surfaces'].setdefault(lay,{'pos':[],'col':[]})
    parts=[(g,1.0)]
    if k=='blue_stripes':   # darker teal stripes parallel to the track edge: 1.6 m bands every 6 m
        bands=unary_union([track.buffer(e+1.6).difference(track.buffer(e)) for e in np.arange(4.0,90,6.0)])
        dark=g.intersection(bands); parts=[(g.difference(bands),1.0),(dark,0.62)]
    tris=[]
    for part,shade in parts:
        for T in tri_cells(part,3.0):
            tris.append(T)
            for v in T: d['pos']+= [round(v[0]+OX,3), round(v[1]+OZ,3), 0.0]
            d['col']+=[shade]*3
    print(k, lay, 'area %.0f m2'%g.area, 'tris',len(tris))
    for p in (g.geoms if hasattr(g,'geoms') else [g]):
        if p.geom_type=='Polygon' and p.area>1: out['zones'].append([[round(x+OX,2),round(z+OZ,2)] for x,z in np.array(p.exterior.coords)])
# ---- off-edge kerbs: red/white blocks along the traced line (1.2 m wide), green and orange solid
ks=json.load(open('kerbs_split.json'))
kerbs={'Env_Kerbs_Red':[], 'Env_Kerbs_White':[], 'Env_Kerbs_Green':[], 'Env_Kerbs_Orange':[]}
def strip_line(P, w, seglen):
    P=np.array(P); L=LineString(P); tot=L.length; out=[]
    m=max(1,int(round(tot/seglen)))
    for i in range(m):
        a=L.interpolate(i*tot/m); b=L.interpolate((i+1)*tot/m); a=np.array(a.coords[0]); b=np.array(b.coords[0])
        d=b-a; d/=np.hypot(*d)+1e-9; nn=np.array([-d[1],d[0]])*w/2
        out.append((a-nn,a+nn,b+nn,b-nn,i))
    return out
kf=[f for f in tr['trace_kerbs']]
edge_keys={(round(e['a_m'],1),round(e['b_m'],1),e['side']) for e in ks['edge']}
# rebuild the env list with coordinates (same classification as mkfix_track)
seg=np.hypot(*np.diff(np.vstack([Q,Q[:1]]),axis=0).T); S=np.concatenate([[0],np.cumsum(seg)])[:-1]; Lt=S[-1]+seg[-1]
nk=0
for f in kf:
    p=f['props']; P=np.array(f['geom']['coords'])
    _,j=kQ.query(P); la=np.einsum('ij,ij->i',P-Q[j],Nr[j]); off=np.median(abs(la))-np.median(hw[j])
    L=np.hypot(*np.diff(P,axis=0).T).sum()
    if p['colour']=='red_white' and p['type']=='flat' and -1.0<off<2.6 and L>5: continue   # built by the page along the edge
    w=p.get('width_m') or (0.9 if p['type'] in ('pyramid','sausage') else 1.2)
    h=0.06 if p['type']=='flat' else 0.12
    for a,b,c,d,i in strip_line(P,w,1.0):
        if p['colour']=='green': lay='Env_Kerbs_Green'
        elif p['colour']=='other': lay='Env_Kerbs_Orange'
        else: lay='Env_Kerbs_Red' if i%2==0 else 'Env_Kerbs_White'
        for v,hh in ((a,0.01),(b,0.01),(c,0.01),(a,0.01),(c,0.01),(d,0.01)):
            kerbs[lay]+=[round(v[0]+OX,3),round(v[1]+OZ,3),h]
    nk+=1
print('off-edge kerbs',nk,{k:len(v)//9 for k,v in kerbs.items()})
out['kerbs']=kerbs
# ---- barriers
BAR={'concrete':('Barriers_Concrete',1.0,0.5),'tecpro_white':('Barriers_WhiteTecpro',1.0,1.0),'tecpro_red':('Barriers_RedTecpro',1.0,1.0),'armco':('Barriers_Armco',0.75,0.3),'tyres':('Barriers_Concrete',0.9,1.0)}
walls={}; fences=[]; barlines=[]
def quad(arr,a,b,ha,hb,hc,hd):
    pass
for f in tr['trace_barriers']:
    p=f['props']; P=np.array(f['geom']['coords']); typ=p['type']
    if typ=='pit_wall': continue   # the page builds the pit wall along the pit lane
    barlines.append([[round(x+OX,2),round(z+OZ,2)] for x,z in P])
    if typ=='catch_fence':
        fences.append({'pts':[[round(x+OX,3),round(z+OZ,3)] for x,z in P],'h':float(p.get('height_m') or 4.0)}); continue
    lay,H,Wd=BAR.get(typ,('Barriers_Concrete',1.0,0.5)); H=float(p.get('height_m') or H)
    d=walls.setdefault(lay,[])
    # offset the box away from the track: the traced line is the track-facing face
    L=LineString(P); tot=L.length; blk=1.5 if 'Tecpro' in lay else 4.0; m=max(1,int(math.ceil(tot/blk)))
    for i in range(m):
        a=np.array(L.interpolate(i*tot/m).coords[0]); b=np.array(L.interpolate((i+1)*tot/m).coords[0])
        mid=(a+b)/2; _,j=kQ.query(mid); away=np.sign(np.dot(mid-Q[j],Nr[j])) or 1
        dv=b-a; dv/=np.hypot(*dv)+1e-9; nn=np.array([-dv[1],dv[0]])
        if np.dot(nn,Nr[j])*away<0: nn=-nn
        gap=0.03 if 'Tecpro' in lay else 0.0
        a2=a+dv*gap; b2=b-dv*gap
        A,B,C,D=a2,b2,b2+nn*Wd,a2+nn*Wd
        def v(pt,h): return [round(pt[0]+OX,3),round(pt[1]+OZ,3),h]
        faces=[(A,B,0,0,H,H),(B,C,0,0,H,H),(C,D,0,0,H,H),(D,A,0,0,H,H)]
        for p0,p1,h0,h1,h2,h3 in faces:
            d+= v(p0,h0)+v(p1,h1)+v(p1,h2)+v(p0,h0)+v(p1,h2)+v(p0,h3)
        d+= v(A,H)+v(B,H)+v(C,H)+v(A,H)+v(C,H)+v(D,H)
print('walls',{k:len(v)//9 for k,v in walls.items()},'fences',len(fences))
out['walls']=walls; out['fences']=fences; out['barlines']=barlines
# ---- floodlight masts, each head faces the nearest track point
masts=[]
for f in tr['trace_points']:
    if f['props']['type']!='floodlight_mast': continue
    x,z=f['geom']['coords']; _,j=kQ.query([x,z]); d=Q[j]-np.array([x,z]); yaw=math.atan2(d[0],d[1])
    masts.append([round(x+OX,2),round(z+OZ,2),round(yaw,3),float(f['props'].get('height_m') or 25.0)])
out['masts']=masts
pts={f['props']['type']:[round(f['geom']['coords'][0]+OX,2),round(f['geom']['coords'][1]+OZ,2)] for f in tr['trace_points'] if f['props']['type']!='floodlight_mast'}
out['points']=pts
out['_doc']="Environment traced in QGIS by the user on Esri World Imagery (2025-10-18), converted by make_env.py: run-off surfaces (clipped to stay off the asphalt, overlaps resolved blue_stripes > blue > sand_paving > gravel > grey > old_tarmac > grass), off-edge kerbs, barriers, catch fences and floodlight masts. Web-app coordinates; vertices [x, z, h] with y = ySurf(x, z) + h."
json.dump(out,open('/home/user/F1-vr/yas-marina-2026/fixes/yas-traced-env.json','w'),separators=(',',':'))
import os; print('size %.1f MB'%(os.path.getsize('/home/user/F1-vr/yas-marina-2026/fixes/yas-traced-env.json')/1e6))
