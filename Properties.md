# Properties

All user-facing settings live in `properties.py`. This page documents every property, what it controls, its defaults, its limits, and which update callbacks it triggers.

---

## PropertyGroup overview

Blender properties must live inside a `PropertyGroup` subclass. This add-on uses four:

| Class | Purpose |
|-------|---------|
| `EFitProximityGroup` | One row in the **Proximity Falloff** per-group fine-tuning list |
| `EFitExclusiveGroup` | One row in the **Groups to Fit** list (Exclusive Vertex Group Fit mode) |
| `EFitOffsetGroup` | One row in the **Offset Fine Tuning** list |
| `EFitProperties` | All top-level add-on settings, registered on `bpy.types.Scene` |

`EFitProperties` holds `CollectionProperty` references to the other three. This is why `EFitProximityGroup`, `EFitExclusiveGroup`, and `EFitOffsetGroup` must be registered *before* `EFitProperties` in `__init__.py`.

The properties are accessed in code as `context.scene.efit_props`.

### StringProperty with search for vertex groups

All vertex group pickers use `StringProperty(search=_group_name_search)` instead of the older `EnumProperty(items=...)` pattern. This stores the group name as a plain string, which is immune to index-drift bugs that `EnumProperty` suffers when vertex groups are added, removed, or reordered on the mesh. The `search=` argument provides autocomplete candidates from `_group_name_search`:

```python
def _group_name_search(self, context, edit_text):
    if context is None:
        return []
    p = context.scene.efit_props
    if p.clothing_obj and p.clothing_obj.type == 'MESH':
        return [vg.name for vg in p.clothing_obj.vertex_groups
                if edit_text.lower() in vg.name.lower()]
    return []
```

The `_resolve_vg_name(value)` helper normalizes empty/None values to `""`.

---

## Mesh selection

### `body_obj`
```python
body_obj: PointerProperty(name="Body", type=bpy.types.Object, poll=_mesh_poll)
```
Eyedropper picker for the body mesh. `_mesh_poll` returns `True` only for mesh objects.

### `clothing_obj`
Same pattern for the clothing mesh.

---

## Fit mode and exclusive toggle

### `ui_tab`
```python
ui_tab: EnumProperty(
    items=[
        ('FULL',   "Fit",    "Fit clothing to the body"),
        ('TOOLS',  "Tools",  "Armature and mesh utilities"),
        ('UPDATE', "Update", "Check for and install updates"),
    ],
    default='FULL',
    update=_on_tab_change,
)
```
Controls which of the three sidebar tabs is active. Tab switching is disabled during preview. The `_on_tab_change` handler in `preview.py` is currently a no-op but reserved for future tab-change side-effects.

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
Controls which vertices are fitted. This property is driven exclusively by `use_exclusive_mode` — it should not be set directly.

### `use_exclusive_mode`
```python
use_exclusive_mode: BoolProperty(
    name="Exclusive Vertex Group Mode",
    default=False,
    update=_on_exclusive_mode_toggle,
)
```
A toggle displayed in the Fit tab. When enabled, `fit_mode` is set to `'EXCLUSIVE'`; when disabled, it is set to `'FULL'`. This is the single authoritative control for fit mode — the `_on_exclusive_mode_toggle` callback syncs `fit_mode` immediately.

### `exclusive_groups`
```python
exclusive_groups: CollectionProperty(type=EFitExclusiveGroup)
```
List of vertex group entries for Exclusive Vertex Group Fit mode. Each entry has `group_name` (StringProperty with search) and `influence` (IntProperty, 0–1000%).

---

## EFitExclusiveGroup, EFitOffsetGroup, and EFitProximityGroup

### `group_name` (all three)
```python
group_name: StringProperty(name="Vertex Group", search=_group_name_search)
```
A searchable text field listing vertex groups from the clothing object. Changing the value in `EFitOffsetGroup` triggers `_on_offset_group_name_update` to recompute cached per-vertex weights. Changing it in `EFitProximityGroup` triggers `_on_proximity_group_name_update`.

### `influence` (EFitExclusiveGroup, EFitOffsetGroup)
```python
influence: IntProperty(default=100, min=0, max=1000, subtype='PERCENTAGE',
                       update=_on_offset_group_influence_update)
```
100% is neutral. 0% pulls flush to body. 200% doubles the gap.

### EFitProximityGroup additional fields

| Property | Default | Description |
|----------|---------|-------------|
| `proximity_mode` | `'POST_SHRINKWRAP'` | When to measure distances (Pre-Fit or Post Shrinkwrap) |
| `proximity_start` | `0.0` | Distance below which vertices get full pull |
| `proximity_end` | `0.05` | Distance above which vertices get no pull |
| `proximity_curve` | `'SMOOTH'` | Falloff curve shape (LINEAR, SMOOTH, SHARP, ROOT) |

All four update via `_on_proximity_group_update` for live preview refresh.

---

## Fit Settings

| Property | Type | Default | Range | Callback |
|----------|------|---------|-------|----------|
| `fit_amount` | Float | 0.67 | 0.0–1.0 | `preview_prop_update` |
| `offset` | Float | 0.005 | 0.0–0.5 | `preview_prop_update` |
| `proxy_triangles` | Int | 300,000 | 10k–2M | None (fit-time only) |
| `preserve_uvs` | Bool | True | — | None (fit-time only) |
| `use_proxy_hull` | Bool | False | — | None (fit-time only) |

`use_proxy_hull` enables the convex-hull body proxy (see [Fitting Pipeline — Hull proxy](Fitting-Pipeline#step-4---optional-hull-proxy)).

---

## Shape Preservation

| Property | Type | Default | Range | Callback |
|----------|------|---------|-------|----------|
| `smooth_factor` | Float | 0.75 | 0.0–2.0 | `smooth_mod_update` |
| `smooth_iterations` | Int | 10 | 0–100 | `smooth_mod_update` |
| `use_proximity_falloff` | Bool | False | — | `preview_prop_update` |
| `proximity_mode` | Enum | `'POST_SHRINKWRAP'` | — | None (fit-time only) |
| `proximity_start` | Float | 0.0 | 0.0–1.0 | `preview_prop_update` |
| `proximity_end` | Float | 0.05 | 0.001–1.0 | `preview_prop_update` |
| `proximity_curve` | Enum | `'SMOOTH'` | — | `preview_prop_update` |

> **Note:** `proximity_mode` has no `update=` callback by design — changing Mode during a live preview has no effect. Mode is evaluated at fit time (when `EFIT_OT_fit.execute()` runs), not during the preview tick. To change the mode, cancel or apply the current preview and re-fit.

---

## Proximity Falloff

### `use_proximity_group_tuning`
```python
use_proximity_group_tuning: BoolProperty(default=False)
```
When True and `proximity_groups` is non-empty, each vertex group uses its own falloff settings. When True but no groups are defined, the global controls still apply with an "Add a group" hint shown.

### `proximity_groups`
```python
proximity_groups: CollectionProperty(type=EFitProximityGroup)
```
Per-vertex-group proximity falloff settings.

---

## Post-Fit Options

| Property | Type | Default | Callback |
|----------|------|---------|----------|
| `post_laplacian` | Bool | False | `smooth_mod_update` |
| `laplacian_factor` | Float | 0.25 | `smooth_mod_update` |
| `laplacian_iterations` | Int | 1 | `smooth_mod_update` |

---

## Preserve Group

| Property | Type | Default | Callback |
|----------|------|---------|----------|
| `preserve_group` | String (search) | `""` | None (fit-time only) |
| `follow_strength` | Float (0–1) | 1.0 | `preview_prop_update` |
| `follow_neighbors` | Int (1–64) | 8 | `preview_prop_update` |

---

## Advanced Adjustments

| Property | Type | Default | Range | Callback |
|----------|------|---------|-------|----------|
| `disp_smooth_passes` | Int | 15 | 0–50 | `preview_prop_update` |
| `disp_smooth_threshold` | Float | 2.0 | 0.5–10.0 | `preview_prop_update` |
| `disp_smooth_min` | Float | 0.05 | 0.0–1.0 | `preview_prop_update` |
| `disp_smooth_max` | Float | 0.80 | 0.0–1.0 | `preview_prop_update` |

---

## Miscellaneous

### `cleanup`
`BoolProperty(name="Replace Previous", default=True)` — clears previous fit data before running a new fit.

### `show_advanced`
`BoolProperty(name="Advanced Settings", default=False)` — master collapse toggle for all advanced sections.

### `offset_groups`
`CollectionProperty(type=EFitOffsetGroup)` — per-group offset fine-tuning entries.

---

## Tools tab properties

### Armature Display
| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `armature_display_type` | Enum | `'STICK'` | How the armature is drawn (Wire, Solid, B-Bone, Envelope, Stick, Octahedral) |
| `armature_show_in_front` | Bool | False | Draw armature in front of other objects |

### Merge Armatures
| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `merge_source_armature` | Pointer (Armature) | None | Base armature that stays |
| `merge_target_armature` | Pointer (Armature) | None | Armature to merge into base |
| `merge_bones` | Bool | True | Combine all bones into one armature |
| `merge_align_first` | Bool | False | Translate source to align root bones first |

### Mesh Split
| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `mesh_split_mode` | Enum | `'LOOSE_PARTS'` | Split by: Loose Parts, Material, or Vertex Group |
| `mesh_split_group` | String | `""` | Vertex group name (when splitting by VG) |

### Mesh Join
| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `mesh_join_merge` | Bool | False | Merge vertices within threshold after joining |
| `mesh_join_threshold` | Float | 0.001 | Merge distance threshold |

---

## Update properties

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `update_save_file` | Bool | True | Save current file before restarting |
| `update_reopen_file` | Bool | True | Reopen file after update |
| `use_nightly_channel` | Bool | False | Check nightly dev builds instead of stable |
| `dev_update_url` | String | `"http://localhost:8198"` | Dev mode update server URL |

---

## Addon Preferences

`EFitAddonPreferences` is registered under **Edit > Preferences > Add-ons > Elastic Clothing Fit**.

### `developer_mode`
```python
developer_mode: BoolProperty(default=False, update=_on_developer_mode_update)
```
Enables developer-facing options (Nightly channel toggle, dev update server URL). The `update=` callback syncs the value to `panels._cached_developer_mode` so the panel draw function never traverses `context.preferences.addons` on every redraw.
