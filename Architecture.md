# Architecture

This page explains how the add-on's modules relate to each other, how data flows through a fit, and what the key data structures look like.

---

## Module dependency diagram

```
__init__.py
 ├── imports properties.py     (PropertyGroup classes for registration)
 ├── imports operators.py      (Operator classes for registration)
 ├── imports panels.py         (Panel class for registration)
 ├── imports armature_ops.py   (Armature operators for registration)
 ├── imports mesh_ops.py       (Mesh operators for registration)
 ├── imports state.py          (session cleanup handler, cache clearing)
 └── imports updater.py        (calls updater.check_for_update() on load)

operators.py
 ├── imports state.py          (reads/writes _efit_cache, _efit_originals, constants)
 ├── imports updater.py        (update operators delegate to updater functions)
 ├── imports preview.py        (_efit_preview_update, _sync_preview_modifiers)
 ├── imports pipeline.py       (all fitting pipeline helpers)
 └── imports deps.py           (PYKDTREE_AVAILABLE flag, BatchKDTree alias)

pipeline.py
 ├── imports state.py          (EFIT_PREFIX, _calc_subdivisions, smoothing, weights, caches)
 ├── imports properties.py     (_resolve_vg_name for vertex group name resolution)
 └── imports deps.py           (BatchKDTree for preserve-follow KDTree construction)

panels.py
 ├── imports _meta.py          (ADDON_VERSION for the version display)
 ├── imports state.py          (_has_blockers_cached, PANEL_CATEGORY)
 ├── imports updater.py        (get_state() to render the update status section)
 └── imports properties.py     (_resolve_vg_name for offset group display)

properties.py
 └── imports state.py          (_mesh_poll, _armature_poll, call_handler)

preview.py
 ├── imports state.py          (reads _efit_cache, _efit_updating guard flag)
 ├── imports properties.py     (_resolve_vg_name)
 └── imports deps.py           (BatchKDTree for preserve-follow KDTree construction)

state.py
 └── (no internal imports — standard library only: math, mathutils, numpy)

updater.py
 └── imports state.py          (import present for future use)

deps.py
 └── (no internal imports — stdlib only: importlib, subprocess, sys, pathlib)
     Exports: PYKDTREE_AVAILABLE (bool), BatchKDTree (class alias)

armature_ops.py
 └── (no internal imports — uses bpy only)

mesh_ops.py
 └── (no internal imports — uses bpy and bmesh only)

_meta.py
 └── (no imports at all — pure constant)
```

**Rule of thumb:** `state.py`, `_meta.py`, `deps.py`, `armature_ops.py`, and `mesh_ops.py` are at the bottom of the dependency tree. Nothing they import from the package would create a circular import. Everything else flows upward. The callback registry in `state.py` is the key mechanism that breaks what would otherwise be a circular dependency between `properties.py` and `preview.py`.

---

## Data flow through a fit

```
User clicks "Fit Clothing"
        │
        ▼
EFIT_OT_fit.execute()               (operators.py)
   │
   ├─ Validates objects and checks for blockers
   ├─ Saves original vertex positions (numpy ndarray)
   │     → state._efit_originals[cloth.name] = flat_list
   │     → cloth["_efit_originals"] = flat_list
   │
   ├─ pipeline._efit_create_proxy()     Creates and subdivides the proxy mesh
   ├─ pipeline._efit_create_hull_proxy()  (optional) Convex hull of body
   ├─ pipeline._efit_classify_vertices()  Sorts vertices into fitted/preserved
   ├─ pipeline._efit_shrinkwrap_proxy()   Snaps proxy to body surface
   ├─ pipeline._efit_transfer_displacements()
   │     Transfers proxy displacement to clothing via BVH
   │     Caches body normals, body distances, offset weights, adjacency
   │
   ├─ state._compute_proximity_weights()  (or _group variant)
   ├─ pipeline._efit_apply_smoothing()    Adaptive crease smoothing
   ├─ pipeline._efit_apply_offset_tuning()  Per-group offset multipliers
   ├─ pipeline._efit_apply_preserve_follow()  Preserved vertices follow
   │
   └─ Populates state._efit_cache = { ... all computed data ... }
        │
        ▼
Preview mode is now active
        │
   User moves a slider
        │
        ▼
_on_preview_prop_update()            (preview.py)
   └─ calls _efit_preview_update(context)
           │
           ├─ Reads state._efit_cache
           ├─ Adjusts displacement for offset delta
           ├─ Re-runs adaptive smoothing (state._smooth_displacements)
           ├─ Recomputes proximity weights from cached distances
           ├─ Applies offset fine-tuning
           ├─ Moves preserved vertices (using cached KDTree)
           └─ Single foreach_set write to mesh + viewport redraw
        │
   User clicks "Apply"
        │
        ▼
EFIT_OT_preview_apply.execute()
   ├─ Applies EFit_Smooth modifier (bakes corrective smooth into mesh)
   ├─ Applies EFit_Laplacian modifier if enabled
   ├─ Restores UVs
   ├─ state._efit_cache.clear()      ← exits preview mode
   └─ Resets fit_mode and use_exclusive_mode to defaults
        │
        ▼
Fit is finalized. state._efit_originals still has the saved positions
so "Remove Fit" can still restore the mesh later.
```

---

## Key data structures

### `state._efit_cache`

A plain Python dict. Empty dict means no preview is active. The fitting operator populates it at the end of `execute()`. The preview engine reads from it on every slider change.

```python
state._efit_cache = {
    'cloth_name':            str,              # Object name of the clothing mesh
    'all_originals':         np.ndarray,       # (N, 3) float64 — rest-pose vertex positions
    'cloth_displacements':   np.ndarray,       # (N_fitted, 3) float64 — raw shrinkwrap displacement per fitted vertex
    'cloth_adj':             dict,             # { vertex_index: [neighbor_indices] } — edge adjacency
    'fitted_indices':        list,             # Vertex indices that were fitted
    'fitted_set':            set,              # set(fitted_indices) — fast membership test
    'preserved_indices':     list,             # Vertex indices in the preserve group
    'has_preserve':          bool,             # True if a preserve group is active
    'preserve_name':         str,              # Name of the preserve vertex group
    'saved_uvs':             dict or None,     # { layer_name: np.ndarray (float32) }
    'cloth_body_normals':    np.ndarray,       # (N_fitted, 3) float64 — nearest body normal per fitted vertex
    'cloth_body_distances':  dict,             # { vertex_index: float } — nearest body surface distance (dict, not ndarray — keyed by vi for proximity weight lookup)
    'original_offset':       float,            # The offset value baked into cloth_displacements
    'offset_group_weights':  dict,             # { group_name: { vertex_index: weight } }
    'proximity_weights':     dict or None,     # { vertex_index: float } — falloff weights
    'vg_membership':         dict,             # { vg_index: { vertex_index: weight } } — vertex group cache
    'smooth_vi_to_pos':      dict,             # { vertex_index: int } — maps vi to positional index in fitted_indices
    'smooth_src_rows':       np.ndarray,       # (E,) int32 — COO edge source indices for neighbour scatter
    'smooth_dst_rows':       np.ndarray,       # (E,) int32 — COO edge destination indices for neighbour scatter
    'smooth_degree':         np.ndarray,       # (N_fitted,) float64 — per-vertex neighbour count
    'smooth_has_nbrs':       np.ndarray,       # (N_fitted,) bool — True if vertex has at least one fitted neighbour
}
```

**Lazily-added entries:**

- `'kd_follow'` — KDTree built on the first preview update call. `c.get('kd_follow')` returns `None` until then.
- `'kd_preserve'` and `'kd_fitted'` — KDTrees built during shrinkwrap boundary zeroing when a preserve group is active.
- `'_prox_key'` — A tuple written by `preview.py` to shadow the current proximity slider values: `(use_falloff, mode, start, end, curve, use_group_tuning, group_snapshot)`. When the key is present and matches the current slider state, `_efit_preview_update` skips recomputing proximity weights and reuses `proximity_weights` from the cache. This avoids redundant weight recalculation on slider drags that don't affect proximity (e.g. moving the Offset slider). The key is busted — `state._efit_cache.pop('_prox_key', None)` — by `_on_proximity_group_prop_update` and `_on_proximity_group_name_update` whenever any proximity input changes.

**Important:** `all_originals` is an `np.ndarray` of shape `(N, 3)`, NOT a dict. Row access `all_originals[vi]` returns a numpy `(3,)` array. This is safe for KDTree operations but NOT safe for Vector arithmetic — wrap with `mathutils.Vector(all_originals[vi])` before doing `+`, `-`, etc.

### `state._efit_originals`

```python
state._efit_originals = {
    'Hoodie': [x0, y0, z0, x1, y1, z1, ...],   # flat float list, length = verts * 3
    'Pants':  [x0, y0, z0, ...],
}
```

Keyed by object name. The flat list format is used because Blender custom properties can store lists of floats but not numpy arrays or dicts of Vectors.

**Why two stores (dict + custom property)?**
In some Blender versions, `bpy.ops.object.modifier_apply()` replaces the mesh data block under the hood. Even though the custom property lives on the *object* (not the mesh), there are edge cases where it becomes unreliable within the same session. The module dict avoids all of that.

### `state._efit_updating`

A simple boolean flag that prevents `_efit_preview_update` from re-entering itself. When the preview engine writes vertex positions, Blender can re-trigger the same update callbacks. The flag short-circuits:

```python
if state._efit_updating:
    return
state._efit_updating = True
try:
    ...
finally:
    state._efit_updating = False
```

### `state._bvh_cache`

A module-level dict caching the body BVH tree. Uses the clear-on-miss pattern:

```python
cached = state._bvh_cache.get(key)
if cached is None:
    state._bvh_cache.clear()          # evict any stale key
    cached = BVHTree.FromPolygons(...)
    state._bvh_cache[key] = cached
```

This guarantees at most one live BVH in memory at any time. The cache is cleared on file load and addon unregister.

---

## Registration order

Blender requires that types are registered before they are referenced. In `__init__.py`:

```python
_classes = (
    EFitAddonPreferences,    # must be first — standalone
    EFitProximityGroup,      # CollectionProperty item — before EFitProperties
    EFitExclusiveGroup,      # CollectionProperty item — before EFitProperties
    EFitOffsetGroup,         # CollectionProperty item — before EFitProperties
    EFitProperties,          # holds all CollectionProperty references
    EFIT_OT_fit,             # operators — order doesn't matter among operators
    ...
    EFIT_OT_armature_display,
    EFIT_OT_merge_armatures,
    EFIT_OT_mesh_split,
    EFIT_OT_mesh_join,
    SVRC_PT_elastic_fit,     # panel — usually last
)
```

`register()` iterates `_classes` forward; `unregister()` iterates in reverse so a type is unregistered before any type that depends on it.

---

## Callback registry

The callback registry in `state.py` breaks the circular dependency between `properties.py` (which defines update callbacks) and `preview.py` (which implements them).

```python
# state.py
_handlers = {}

def register_handler(name, fn):
    _handlers[name] = fn

def call_handler(name, self, context):
    fn = _handlers.get(name)
    if fn:
        fn(self, context)
```

In `properties.py`, each update callback is a shim:

```python
def _on_preview_prop_update(self, context):
    state.call_handler('preview_prop_update', self, context)
```

In `__init__.py`, the real handlers are registered at addon startup:

```python
from .preview import _on_preview_prop_update
state.register_handler('preview_prop_update', _on_preview_prop_update)
```

This means properties.py never imports from preview.py, and the handler functions are only resolved once all modules are loaded.

---

## Session cleanup

When a `.blend` file is loaded, all in-memory caches must be cleared to prevent stale data from a previous session. `__init__.py` registers a persistent handler:

```python
@bpy.app.handlers.persistent
def _efit_session_cleanup_on_load(_):
    state._efit_cache.clear()
    state._efit_originals.clear()
    state._bvh_cache.clear()
    _collapse_all_panels()
```

The `@persistent` decorator ensures this handler survives file loads (normally Blender clears handlers on load). `_collapse_all_panels()` resets all `show_*` toggles to `False` so the panel starts in a clean state.