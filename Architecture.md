# Architecture

This page explains how the add-on's modules relate to each other, how data flows through a fit, and what the key data structures look like.

---

## Module dependency diagram

```
__init__.py
 ├── imports properties.py   (PropertyGroup classes for registration)
 ├── imports operators.py    (Operator classes for registration)
 ├── imports panels.py       (Panel class for registration)
 └── imports updater.py      (calls updater.check_for_update() on load)

operators.py
 ├── imports state.py        (reads/writes _efit_cache, _efit_originals, constants)
 ├── imports updater.py      (update operators delegate to updater functions)
 └── imports preview.py      (_efit_preview_update, _sync_preview_modifiers)

panels.py
 ├── imports state.py        (_has_blockers, PANEL_CATEGORY)
 └── imports updater.py      (get_state() to render the update status section)

properties.py
 ├── imports state.py        (_mesh_poll for PointerProperty poll functions)
 └── imports preview.py      (all update= callbacks for sliders and dropdowns)

preview.py
 └── imports state.py        (reads _efit_cache, _efit_updating guard flag)

state.py
 └── (no internal imports - only standard library: math, mathutils)

updater.py
 └── imports state.py        (import present; no state attributes currently referenced)
```

**Rule of thumb:** `state.py` and `updater.py` are at the bottom of the dependency tree. Nothing they import from the package would create a circular import. Everything else flows upward.

---

## Data flow through a fit

```
User clicks "Fit Clothing"
        │
        ▼
EFIT_OT_fit.execute()          (operators.py)
   │
   ├─ Validates objects
   ├─ Saves original vertex positions
   │     → state._efit_originals[cloth.name] = flat_array
   │     → cloth["_efit_originals"] = flat_array
   │
   ├─ Creates proxy mesh (duplicate of clothing)
   ├─ Subdivides proxy to target triangle count
   ├─ Shrinkwraps proxy onto body surface
   ├─ Transfers proxy displacement to clothing via BVH
   ├─ Runs adaptive displacement smoothing
   ├─ Applies offset fine-tuning (per vertex group)
   ├─ Moves preserved vertices to follow nearby fitted areas
   │
   └─ Populates state._efit_cache = { ... all computed data ... }
        │
        ▼
Preview mode is now active
        │
   User moves a slider
        │
        ▼
_on_preview_prop_update()      (preview.py)
   └─ calls _efit_preview_update(context)
           │
           ├─ Reads state._efit_cache
           ├─ Reapplies displacement with current slider values
           ├─ Re-runs adaptive smoothing
           ├─ Re-applies offset fine-tuning
           └─ Moves preserved vertices (using cached KDTree)
                │
                ▼
           cloth.data.update()  ← mesh updates in 3D view
        │
   User clicks "Apply"
        │
        ▼
EFIT_OT_preview_apply.execute()
   ├─ Applies EFit_Smooth modifier (bakes corrective smooth into mesh)
   ├─ Runs symmetrize if enabled
   ├─ Applies EFit_Laplacian modifier if enabled
   ├─ Restores UVs
   └─ state._efit_cache.clear()   ← exits preview mode
        │
        ▼
Fit is finalized. state._efit_originals still has the saved positions
so "Remove Fit" can still restore the mesh.
```

---

## Key data structures

### `state._efit_cache`

A plain Python dict. Empty dict means no preview is active. The fitting operator populates it at the end of `execute()`. The preview engine reads from it on every slider change.

```python
state._efit_cache = {
    'cloth_name':           str,            # Object name of the clothing mesh
    'all_originals':        dict,           # { vertex_index: Vector } - rest-pose positions
    'cloth_displacements':  dict,           # { vertex_index: Vector } - raw shrinkwrap displacement
    'cloth_adj':            dict,           # { vertex_index: [neighbor_indices] } - edge adjacency
    'fitted_indices':       list,           # List of vertex indices that were fitted
    'preserved_indices':    list,           # List of vertex indices in the preserve group
    'has_preserve':         bool,           # True if a preserve group is active
    'preserve_name':        str,            # Name of the preserve vertex group
    'saved_uvs':            dict or None,   # { layer_name: [Vector2D] } - saved UV coords
    'cloth_body_normals':   dict,           # { vertex_index: Vector } - nearest body normal per vertex
    'original_offset':      float,          # The offset value baked into cloth_displacements
    'offset_group_weights': dict,           # { group_name: { vertex_index: weight } }
}
```

`'kd_follow'` is **not** in the initial dict. `preview.py` adds it lazily on the first preview update (`c['kd_follow'] = kd_follow`) and reuses it on subsequent updates. `c.get('kd_follow')` returns `None` until then.

**Why a flat dict instead of a class?**
Blender operators don't persist state between calls - every `execute()` is stateless. A module-level dict is the standard Blender pattern for holding data that needs to live between operator calls.

### `state._efit_originals`

```python
state._efit_originals = {
    'Hoodie': [x0, y0, z0, x1, y1, z1, ...],   # flat float array, length = verts * 3
    'Pants':  [x0, y0, z0, ...],
}
```

Keyed by object name. Only holds data for objects that have been fitted in the current Blender session. This is the *primary* store for Remove Fit. The custom property `obj["_efit_originals"]` is a secondary store that survives saving the `.blend` file.

**Why two stores?**
In some Blender versions, `bpy.ops.object.modifier_apply()` creates a new mesh data block under the hood. Even though the custom property lives on the *object* (not the mesh), there are edge cases where it becomes unreliable within the same session. The module dict avoids all of that.

### `state._efit_updating`

A simple boolean flag:

```python
state._efit_updating = False
```

When the preview engine writes new vertex positions back to the mesh, that write can trigger the same property update callbacks again (Blender fires `update=` callbacks on any property change, including programmatic ones). The flag prevents infinite recursion:

```python
def _efit_preview_update(context):
    if state._efit_updating:
        return          # already running - skip this re-entrant call
    state._efit_updating = True
    try:
        # ... do the work ...
    finally:
        state._efit_updating = False   # always reset even if an exception occurs
```

---

## Registration order

Blender requires that types are registered before they are referenced. In `__init__.py`:

```python
_classes = (
    EFIT_AddonPreferences,   # must be first - it's standalone
    EFitExclusiveGroup,      # CollectionProperty item type - must be before EFitProperties
    EFitOffsetGroup,         # CollectionProperty item type - must be before EFitProperties
    EFitProperties,          # holds CollectionProperty(type=EFitExclusiveGroup) etc.
    EFIT_OT_fit,             # operators - order doesn't matter for operators
    ...
    SVRC_PT_elastic_fit,     # panel - usually last
)
```

`register()` iterates `_classes` forward; `unregister()` iterates in reverse. Reversing on unregister ensures a type is unregistered before any type that depends on it.
