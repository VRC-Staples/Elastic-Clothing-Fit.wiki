# Properties

All user-facing settings live in `properties.py`. This page documents every property, what it controls, its defaults, its limits, and which update callbacks it triggers.

---

## PropertyGroup overview

Blender properties must live inside a `PropertyGroup` subclass. This add-on uses three:

| Class | Purpose |
|-------|---------|
| `EFitExclusiveGroup` | One row in the **Groups to Fit** list (Exclusive Vertex Group Fit mode) |
| `EFitOffsetGroup` | One row in the **Offset Fine Tuning** list |
| `EFitProperties` | All top-level add-on settings, registered on `bpy.types.Scene` |

`EFitProperties` holds `CollectionProperty(type=EFitExclusiveGroup)` and `CollectionProperty(type=EFitOffsetGroup)`, which means it contains lists of those smaller groups. This is why `EFitExclusiveGroup` and `EFitOffsetGroup` must be registered *before* `EFitProperties` in `__init__.py`.

The properties are accessed in code as `context.scene.efit_props`.

---

## Mesh selection

### `body_obj`
```python
body_obj: PointerProperty(name="Body", type=bpy.types.Object, poll=_mesh_poll)
```
An eyedropper that lets the user pick the body mesh. `_mesh_poll` in `state.py` ensures only mesh objects can be selected:
```python
def _mesh_poll(self, obj):
    return obj.type == 'MESH'
```

### `clothing_obj`
Same pattern as `body_obj` but for the clothing mesh.

---

## Fit mode

### `fit_mode`
```python
fit_mode: EnumProperty(
    items=[
        ('FULL',      "Full Mesh Fit",             "..."),
        ('EXCLUSIVE', "Exclusive Vertex Group Fit", "..."),
    ],
    default='FULL',
)
```
Controls which vertices are fitted. `FULL` fits the entire mesh (with optional preserve group). `EXCLUSIVE` fits only the vertex groups listed in `exclusive_groups`. The value resets to `'FULL'` after Apply or Cancel.

### `exclusive_groups`
```python
exclusive_groups: CollectionProperty(type=EFitExclusiveGroup)
```
A list of `EFitExclusiveGroup` items. Each has a `group_name` (dropdown) and `influence` (0–1000%). In EVGF mode, the union of all listed groups is fitted. Only shown in the panel when `fit_mode == 'EXCLUSIVE'`.

---

## EFitExclusiveGroup and EFitOffsetGroup

Both classes have the same two fields:

### `group_name`
```python
group_name: EnumProperty(items=_group_name_items)
```
A dropdown listing vertex groups from the clothing object. The items callback `_group_name_items` builds the list dynamically from `p.clothing_obj.vertex_groups` in *reverse* creation order so the newest group appears at the top.

**Important: enum items caching.** Blender may garbage-collect the list returned by an items callback between frames. To prevent this, `properties.py` stores the list in a module-level variable:

```python
_group_name_items_cache = []

def _group_name_items(self, context):
    global _group_name_items_cache
    items = [("", "None", "")]
    if context is not None:
        p = context.scene.efit_props
        if p.clothing_obj:
            for vg in reversed(p.clothing_obj.vertex_groups):
                items.append((vg.name, vg.name, ""))
    _group_name_items_cache = items   # keep a reference so GC can't collect it
    return items
```

`context` can be `None` during undo/redo (Blender calls items callbacks even then), so the guard `if context is not None` is required.

For `EFitOffsetGroup`, the `group_name` property also has `update=_on_offset_group_name_update` - changing which group an entry points to triggers a re-computation of the per-vertex offset weights in the cache.

### `influence`
```python
influence: IntProperty(default=100, min=0, max=1000, subtype='PERCENTAGE')
```
100% is neutral (same offset as the global Offset value). 0% pulls flush to the body. 200% doubles the gap. `update=_on_offset_group_influence_update` triggers a preview refresh when the value changes.

---

## Fit Settings

### `fit_amount`
```python
fit_amount: FloatProperty(default=0.67, min=0.0, max=1.0, step=1)
```
How tightly the clothing hugs the body. 1.0 = full displacement applied. 0.0 = clothing stays at its original positions. The `step=1` sets the arrow-key increment to 0.01 (Blender's `step` is in units of 0.01). `update=_on_preview_prop_update`.

### `offset`
```python
offset: FloatProperty(default=0.005, min=0.0, max=0.5, step=0.01, precision=4, subtype='DISTANCE')
```
The gap between the fitted clothing and the body surface. `subtype='DISTANCE'` means Blender displays it in scene units. The 4-decimal precision is needed because 0.005 is a typical value in real-world scale scenes. `update=_on_preview_prop_update`.

### `proxy_triangles`
```python
proxy_triangles: IntProperty(default=300000, min=10000, max=2000000, step=50000)
```
Target triangle count for the proxy mesh. Higher = more accurate displacement transfer but longer fit time. No `update=` callback - this only affects the fit, not the preview.

### `preserve_uvs`
```python
preserve_uvs: BoolProperty(default=True)
```
If True, UV coordinates are saved before fitting and restored afterwards. No `update=` callback - only affects the fit.

---

## Shape Preservation

### `smooth_factor`
```python
smooth_factor: FloatProperty(default=0.75, min=0.0, max=2.0, update=_on_smooth_mod_update)
```
The Factor of the `CORRECTIVE_SMOOTH` modifier added to the clothing. Higher values push the clothing back toward its original shape more aggressively. `_on_smooth_mod_update` updates the modifier in real time during preview.

### `smooth_iterations`
```python
smooth_iterations: IntProperty(default=10, min=0, max=100, update=_on_smooth_mod_update)
```
How many corrective smooth iterations to apply. Setting to 0 removes the modifier entirely. `_on_smooth_mod_update` adds or removes the modifier as needed.

---

## Post-Fit Options

### `post_symmetrize` / `symmetrize_axis`
```python
post_symmetrize: BoolProperty(default=False)
symmetrize_axis: EnumProperty(
    items=[
        ('POSITIVE_X', "+X to -X", "..."),
        ('NEGATIVE_X', "-X to +X", "..."),
        # ... all 6 axis directions
    ],
    default='POSITIVE_X',
)
```
When `post_symmetrize` is True, Blender's Symmetrize operation is run at Apply time to mirror one side of the clothing to the other. The axis dropdown is only shown in the panel when `post_symmetrize` is True. No `update=` callback - only affects Apply.

### `post_laplacian` / `laplacian_factor` / `laplacian_iterations`
```python
post_laplacian:      BoolProperty(default=False, update=_on_smooth_mod_update)
laplacian_factor:    FloatProperty(default=0.25, min=0.0, max=10.0, update=_on_smooth_mod_update)
laplacian_iterations: IntProperty(default=1, min=1, max=50, update=_on_smooth_mod_update)
```
Controls a `LAPLACIANSMOOTH` modifier added to the clothing during preview. This is an extra smoothing pass on top of the corrective smooth, applied at the mesh level rather than the displacement level. Useful for cleaning up small surface irregularities. The modifier is added/removed live via `_on_smooth_mod_update`.

---

## Preserve Group

### `preserve_group`
```python
preserve_group: EnumProperty(items=_preserve_group_items)
```
A dropdown listing vertex groups from the clothing. Uses `_preserve_group_items`, which is the same pattern as `_group_name_items` but operates on `self.clothing_obj` directly (because `self` here is the `EFitProperties` instance, which has `clothing_obj` as a direct attribute). No `update=` callback - only affects the fit.

### `follow_strength`
```python
follow_strength: FloatProperty(default=1.0, min=0.0, max=1.0, update=_on_preview_prop_update)
```
How strongly preserved vertices follow nearby fitted areas. 1.0 = full follow. 0.0 = preserved vertices don't move at all. `update=_on_preview_prop_update` - changing this is live during preview.

---

## Advanced Adjustments

### `disp_smooth_passes`
```python
disp_smooth_passes: IntProperty(default=15, min=0, max=50, update=_on_preview_prop_update)
```
How many adaptive smoothing passes to run. More passes = smoother crease areas but more processing time per preview update.

### `disp_smooth_threshold`
```python
disp_smooth_threshold: FloatProperty(default=2.0, min=0.5, max=10.0, step=1, update=_on_preview_prop_update)
```
The multiplier applied to the median gradient to set the crease-detection threshold. Lower values treat gentle gradients as creases (more smoothing overall). Higher values only smooth sharp discontinuities.

### `disp_smooth_min`
```python
disp_smooth_min: FloatProperty(default=0.05, min=0.0, max=1.0, step=1, update=_on_preview_prop_update)
```
The blend weight applied to smooth areas (below the gradient threshold). Keeping this low (0.0–0.1) preserves surface detail in flat areas.

### `disp_smooth_max`
```python
disp_smooth_max: FloatProperty(default=0.80, min=0.0, max=1.0, step=1, update=_on_preview_prop_update)
```
The blend weight applied to crease areas (above the gradient threshold). Higher values smooth creases more aggressively.

### `follow_neighbors`
```python
follow_neighbors: IntProperty(default=8, min=1, max=64, update=_on_preview_prop_update)
```
How many nearby fitted vertices each preserved vertex samples when calculating how much to follow. Higher values produce a smoother transition at the boundary between preserved and fitted areas, but increase computation time per preview update.

---

## Miscellaneous

### `cleanup`
```python
cleanup: BoolProperty(name="Replace Previous", default=True)
```
When True, existing `EFit_` modifiers and stored originals are cleared before the new fit runs. Disabling this lets you stack fits or manually manage fit data.

### `show_advanced`
```python
show_advanced: BoolProperty(name="Advanced Settings", default=False)
```
Controls whether the Advanced Settings section is expanded in the panel. Blender stores this per-scene.

### `offset_groups`
```python
offset_groups: CollectionProperty(type=EFitOffsetGroup)
```
The list of per-group offset fine-tuning entries (Full Mesh Fit mode only).

---

## Update / Dev Properties

### `update_save_file`
```python
update_save_file: BoolProperty(name="Save current file before restarting", default=True)
```
Shown in the panel when a download is ready. If True, the install_restart operator calls `bpy.ops.wm.save_mainfile()` before restarting.

### `update_reopen_file`
```python
update_reopen_file: BoolProperty(name="Reopen file after update", default=True)
```
If True, the startup script timer will call `bpy.ops.wm.open_mainfile()` at 3.5 seconds after Blender restarts, reopening the file that was open before the restart.

### `dev_local_zip`, `dev_override_newer`, `dev_override_uptodate`
Developer-only properties shown in the panel only when **Developer Testing** is enabled in add-on preferences. See [Updater](https://github.com/VRC-Staples/Elastic-Clothing-Fit/wiki/Updater) for details.
