# Convert user traces (WGS84) to model coords (x east, z south, metres, glTF origin). Writes traces_model.json.
import fiona, json, math, numpy as np
T=json.load(open('/home/user/F1-vr/yas-marina-2026/qgis-trace-kit/kit_transform.json'))
def to_model(lon,lat):
    E=(lon-T['lon0'])*T['m_per_deg_lon']-T['dE']; N=(lat-T['lat0'])*T['m_per_deg_lat']-T['dN']
    e=E/T['scale']; n=N/T['scale']   # rot ~ 0
    return [round(e,3), round(-n,3)]
def conv(g):
    t=g['type']; c=g['coordinates']
    if t=='Point': return {'type':t,'coords':to_model(*c[:2])}
    if t=='LineString': return {'type':t,'coords':[to_model(*p[:2]) for p in c]}
    if t=='Polygon': return {'type':t,'coords':[[to_model(*p[:2]) for p in r] for r in c]}
    if t.startswith('Multi'): return {'type':t,'coords':[conv({'type':t[5:],'coordinates':x})['coords'] for x in c]}
    raise Exception(t)
G='user.gpkg'; out={}
for L in fiona.listlayers(G):
    if not L.startswith('trace') or L=='trace_info': continue
    with fiona.open(G,layer=L) as f:
        out[L]=[dict(props={k:v for k,v in dict(x['properties']).items()}, geom=conv(x['geometry'])) for x in f if x['geometry']]
json.dump(out,open('traces_model.json','w'))
# sanity: track edges vs model centre line
C=np.array(json.load(open('/home/user/F1-vr/yas-marina-2026/yas-marina-2026/centerline.json'))['points'])[:,[0,2]]
from collections import defaultdict
for f in out['trace_track_edges']:
    P=np.array(f['geom']['coords']) if f['geom']['type']=='LineString' else np.array(f['geom']['coords'][0])
    d=np.hypot(P[:,None,0]-C[None,:,0],P[:,None,1]-C[None,:,1]); i=d.argmin(1); dm=d.min(1)
    t=np.roll(C,-1,0)-np.roll(C,1,0); t/=np.hypot(t[:,0],t[:,1])[:,None]
    lat=(P[:,0]-C[i,0])*(-t[i,1])+(P[:,1]-C[i,1])*t[i,0]   # + = right (normal (-tz,tx)), x/z frame
    print(f['props']['side'], len(P),'idx',i.min(),i.max(),'lat median %.2f  p10 %.2f p90 %.2f'%(np.median(lat),np.percentile(lat,10),np.percentile(lat,90)))
