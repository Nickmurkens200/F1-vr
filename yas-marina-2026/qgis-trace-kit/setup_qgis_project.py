# Yas Marina tracing kit: QGIS project setup.
# In QGIS: Plugins > Python Console > "Show Editor" (notepad icon) > open this file > Run (green triangle).
# It loads yas_trace_kit.gpkg (same folder), adds satellite basemaps, drop-down lists, colours, labels and snapping,
# then saves yas_trace_project.qgz next to it. Afterwards just open yas_trace_project.qgz.
import os
from qgis.core import (QgsProject, QgsVectorLayer, QgsRasterLayer, QgsEditorWidgetSetup, QgsCoordinateReferenceSystem,
                       QgsSnappingConfig, QgsTolerance, QgsPalLayerSettings, QgsVectorLayerSimpleLabeling, QgsTextFormat,
                       QgsFillSymbol, QgsLineSymbol, QgsMarkerSymbol, QgsRendererCategory, QgsCategorizedSymbolRenderer,
                       QgsSingleSymbolRenderer, QgsDefaultValue)
from qgis.PyQt.QtGui import QColor
from qgis.utils import iface

try:
    HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:  # run from the console editor without __file__
    HERE = os.path.dirname(iface.activeLayer().source().split('|')[0]) if iface.activeLayer() else os.getcwd()
GPKG = os.path.join(HERE, 'yas_trace_kit.gpkg')
if not os.path.exists(GPKG):
    raise Exception('yas_trace_kit.gpkg not found next to this script: ' + GPKG)

prj = QgsProject.instance()
prj.clear()
prj.setCrs(QgsCoordinateReferenceSystem('EPSG:3857'))
root = prj.layerTreeRoot()

# ---- basemaps (bottom). Esri = GeoEye-1 capture of 2025-10-18 (the image the model is aligned to).
def xyz(name, url, zmax):
    lyr = QgsRasterLayer('type=xyz&url=' + url + '&zmax=%d&zmin=0' % zmax, name, 'wms')
    if lyr.isValid():
        prj.addMapLayer(lyr, False); root.insertLayer(-1, lyr)
    else:
        print('Could not add basemap', name)
    return lyr
xyz('Esri World Imagery (2025-10-18)', 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/%7Bz%7D/%7By%7D/%7Bx%7D', 19)
g = xyz('Google Satellite (optional, date unknown)', 'https://mt1.google.com/vt/lyrs%3Ds%26x%3D%7Bx%7D%26y%3D%7By%7D%26z%3D%7Bz%7D', 21)
if g and g.isValid():
    root.findLayer(g.id()).setItemVisibilityChecked(False)

def load(name):
    lyr = QgsVectorLayer(GPKG + '|layername=' + name, name, 'ogr')
    if not lyr.isValid():
        raise Exception('Could not load layer ' + name)
    prj.addMapLayer(lyr, False); root.insertLayer(0, lyr)
    return lyr

def value_map(lyr, field, values):
    idx = lyr.fields().indexOf(field)
    lyr.setEditorWidgetSetup(idx, QgsEditorWidgetSetup('ValueMap', {'map': [{v: v} for v in values]}))

def default(lyr, field, value):
    lyr.setDefaultValueDefinition(lyr.fields().indexOf(field), QgsDefaultValue("'%s'" % value))

def categorized(lyr, field, cats, kind):
    out = []
    for value, colour in cats:
        if kind == 'fill':
            c = QColor(colour); fill = '%d,%d,%d,110' % (c.red(), c.green(), c.blue())
            sym = QgsFillSymbol.createSimple({'color': fill, 'outline_color': colour, 'outline_width': '0.5'})
        elif kind == 'line':
            sym = QgsLineSymbol.createSimple({'color': colour, 'width': '0.9'})
        else:
            sym = QgsMarkerSymbol.createSimple({'name': 'circle', 'color': colour, 'size': '3.2', 'outline_color': 'black'})
        out.append(QgsRendererCategory(value, sym, value))
    lyr.setRenderer(QgsCategorizedSymbolRenderer(field, out))

def labels(lyr, expr, size=9, colour='#ffff00'):
    s = QgsPalLayerSettings(); s.fieldName = expr; s.isExpression = True; s.enabled = True
    f = QgsTextFormat(); f.setSize(size); f.setColor(QColor(colour))
    f.buffer().setEnabled(True); f.buffer().setColor(QColor('black')); f.buffer().setSize(0.8)
    s.setFormat(f); lyr.setLabeling(QgsVectorLayerSimpleLabeling(s)); lyr.setLabelsEnabled(True)

# ---- reference layers (look, don't edit)
ref_scope = load('ref_scope'); ref_scope.setRenderer(QgsSingleSymbolRenderer(QgsFillSymbol.createSimple({'color': '0,0,0,0', 'outline_color': '#ffffff', 'outline_width': '0.8', 'outline_style': 'dash'})))
ref_areas = load('ref_priority_areas')
ref_areas.setRenderer(QgsCategorizedSymbolRenderer('priority', [
    QgsRendererCategory(1, QgsFillSymbol.createSimple({'color': '0,0,0,0', 'outline_color': '#ff3030', 'outline_width': '0.9'}), 'priority 1'),
    QgsRendererCategory(2, QgsFillSymbol.createSimple({'color': '0,0,0,0', 'outline_color': '#ff9a00', 'outline_width': '0.7'}), 'priority 2'),
    QgsRendererCategory(3, QgsFillSymbol.createSimple({'color': '0,0,0,0', 'outline_color': '#ffe000', 'outline_width': '0.5'}), 'priority 3')]))
labels(ref_areas, '"area"', 10, '#ffffff')
ref_cl = load('ref_centerline'); ref_cl.setRenderer(QgsSingleSymbolRenderer(QgsLineSymbol.createSimple({'color': '#ff00ff', 'width': '0.4', 'line_style': 'dash'})))
ref_pit = load('ref_pitlane'); ref_pit.setRenderer(QgsSingleSymbolRenderer(QgsLineSymbol.createSimple({'color': '#00ff80', 'width': '0.4', 'line_style': 'dash'})))
ref_marks = load('ref_distance_marks'); ref_marks.setRenderer(QgsSingleSymbolRenderer(QgsMarkerSymbol.createSimple({'name': 'circle', 'color': '#ff00ff', 'size': '1.4'})))
labels(ref_marks, "\"dist_m\" || ' m'", 7, '#ffb0ff')
ref_turns = load('ref_turns'); ref_turns.setRenderer(QgsSingleSymbolRenderer(QgsMarkerSymbol.createSimple({'name': 'star', 'color': '#ffff00', 'size': '4'})))
labels(ref_turns, '"turn"', 12)
for l in (ref_scope, ref_areas, ref_cl, ref_pit, ref_marks, ref_turns):
    l.setReadOnly(True)

# ---- layers to trace into
RUNOFF = [('blue', '#008c95'), ('blue_stripes', '#00b3bd'), ('grey', '#7d8288'), ('sand_paving', '#d8c39a'), ('grass', '#4c9a2a'),
          ('gravel', '#c9a86b'), ('old_tarmac', '#2c2f36'), ('paving', '#cfc6b4')]
KERB_TYPES = ['flat', 'pyramid', 'sausage']
KERB_COLOURS = ['red_white', 'green', 'blue', 'other']
BARRIERS = [('concrete', '#d8d8d8'), ('armco', '#8fa6bf'), ('tecpro_red', '#e02020'), ('tecpro_white', '#ffffff'), ('tyres', '#202020'), ('catch_fence', '#ffd000'), ('pit_wall', '#ff7f00')]
PIT = [('pit_wall_face', '#ff7f00'), ('garage_front', '#00e5ff'), ('fast_lane_line', '#ffffff'), ('pit_entry_edge', '#7cff00'), ('pit_exit_edge', '#00ff9c'), ('tunnel_portal', '#ff40ff'), ('speed_line', '#ffff00')]
POINTS = [('floodlight_mast', '#ffffff'), ('pit_exit_merge', '#00ff9c'), ('pit_entry_split', '#7cff00'), ('other', '#ff40ff')]

edges = load('trace_track_edges'); value_map(edges, 'side', ['left', 'right'])
categorized(edges, 'side', [('left', '#00ffff'), ('right', '#ff8000')], 'line')
runoff = load('trace_runoff'); value_map(runoff, 'type', [v for v, _ in RUNOFF]); default(runoff, 'type', 'blue')
categorized(runoff, 'type', RUNOFF, 'fill')
kerbs = load('trace_kerbs'); value_map(kerbs, 'type', KERB_TYPES); value_map(kerbs, 'colour', KERB_COLOURS); value_map(kerbs, 'side', ['inside', 'outside'])
default(kerbs, 'type', 'flat'); default(kerbs, 'colour', 'red_white')
categorized(kerbs, 'type', [('flat', '#ff2a2a'), ('pyramid', '#ff9de0'), ('sausage', '#ffe000')], 'line')
bars = load('trace_barriers'); value_map(bars, 'type', [v for v, _ in BARRIERS]); value_map(bars, 'fence_on_top', ['yes', 'no'])
default(bars, 'type', 'concrete'); default(bars, 'fence_on_top', 'no')
categorized(bars, 'type', BARRIERS, 'line')
pit = load('trace_pitlane'); value_map(pit, 'type', [v for v, _ in PIT]); categorized(pit, 'type', PIT, 'line')
pts = load('trace_points'); value_map(pts, 'type', [v for v, _ in POINTS]); categorized(pts, 'type', POINTS, 'marker')
load('trace_info')

# ---- snapping to vertices + segments of all layers, 12 px
cfg = prj.snappingConfig()
cfg.setEnabled(True)
cfg.setMode(QgsSnappingConfig.AllLayers)
try:
    from qgis.core import Qgis
    cfg.setTypeFlag(Qgis.SnappingTypes(Qgis.SnappingType.Vertex | Qgis.SnappingType.Segment))
except Exception:
    try:
        cfg.setType(QgsSnappingConfig.VertexAndSegment)
    except Exception:
        pass
cfg.setTolerance(12)
cfg.setUnits(QgsTolerance.Pixels)
prj.setSnappingConfig(cfg)

if iface:
    iface.mapCanvas().setExtent(iface.mapCanvas().mapSettings().layerExtentToOutputExtent(ref_scope, ref_scope.extent()))
    iface.mapCanvas().refresh()
out = os.path.join(HERE, 'yas_trace_project.qgz')
prj.write(out)
print('Yas tracing project ready and saved to', out)
