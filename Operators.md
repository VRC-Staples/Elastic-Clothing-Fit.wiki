# Operators

Every button in the add-on panel corresponds to a Blender *operator*. This page documents all operators: their `bl_idname`, when they are available, and what they do.

---

## What is an operator?

In Blender, an operator is a unit of work that:
- Can be registered as undoable (via `bl_options = {'REGISTER', 'UNDO'}`)
- Has a `poll()` class method that returns `True` or `False` — if `False`, the button is greyed out
- Has an `execute()` method that does the work and returns `{'FINISHED'}` or `{'CANCELLED'}`

Example — the simplest operator in this add-on:

```python
class EFIT_OT_offset_group_add(Operator):
    bl_idname  = "efit.offset_group_add"
    bl_label   = "Add Offset Group"
    bl_options = {'REGISTER', 'UNDO'}

    @classmethod
    def poll(cls, context):
        return not state._efit_cache

    def execute(self, context):
        item           = context.scene.efit_props.offset_groups.add()
        item.influence = 100
        return {'FINISHED'}
```

The `poll()` disables the button during preview. `bl_options = {'REGISTER', 'UNDO'}` means the action can be undone with Ctrl+Z.

---

## Fitting operators

### `efit.fit` — Fit Clothing

**Class:** `EFIT_OT_fit` | **Options:** REGISTER, UNDO

The main operator. Runs the full fitting pipeline and enters preview mode.

**Poll conditions (button greyed out when any are true):**
- No clothing or body object selected
- Clothing and body are the same object
- A preview is already active (`state._efit_cache` is non-empty)
- Fit mode is EXCLUSIVE and no valid vertex groups are in the Groups to Fit list

**What it does:** See [Fitting Pipeline](Fitting-Pipeline) for the full step-by-step walkthrough. The operator orchestrates calls to `pipeline.py` functions and populates `state._efit_cache`.

---

### `efit.preview_apply` — Apply Fit

**Class:** `EFIT_OT_preview_apply` | **Options:** REGISTER, UNDO

Finalizes the fit by baking preview modifiers into the mesh.

**Poll:** Only available when `state._efit_cache` is non-empty.

**What it does, in order:**
1. Applies the corrective smooth modifier (`EFit_Smooth`) if present.
2. Applies the Laplacian smooth modifier (`EFit_Laplacian`) if present.
3. Restores UVs if they were saved.
4. Clears `state._efit_cache` to exit preview mode.
5. Resets `fit_mode` to `'FULL'`, `use_exclusive_mode` to `False`, and `ui_tab` to `'FULL'`.

Note: `state._efit_originals` is NOT cleared — the saved positions remain so Remove Fit can still restore the mesh.

---

### `efit.preview_cancel` — Cancel Fit

**Class:** `EFIT_OT_preview_cancel` | **Options:** REGISTER, UNDO

Discards the fit and restores the clothing to its pre-fit state.

**Poll:** Only available when `state._efit_cache` is non-empty.

**What it does:**
1. Removes preview modifiers (`EFit_Smooth`, `EFit_Laplacian`).
2. Restores vertex positions from `state._efit_originals` using `foreach_set` with a numpy buffer.
3. Clears BOTH `state._efit_cache` and `state._efit_originals` (and the custom property). Both are cleared because the mesh is back to its original state.
4. Resets `fit_mode`, `use_exclusive_mode`, and `ui_tab` to defaults.

---

### `efit.remove` — Remove Fit

**Class:** `EFIT_OT_remove` | **Options:** REGISTER, UNDO

Removes all fit data and restores the original mesh. Works even after a fit has been applied.

**Poll:** Available whenever a clothing object is selected.

**What it does:** Calls `state._remove_efit(cloth)` which clears the cache, removes `EFit_` modifiers, restores positions from the flat array (checking the module dict first, then falling back to the custom property), and removes orphaned proxy objects.

---

## Utility operators

### `efit.clear_blockers` — Clear Blockers

**Class:** `EFIT_OT_clear_blockers` | **Options:** REGISTER, UNDO

Removes shape keys and non-EFit, non-armature modifiers from the clothing.

**What it does:**
1. Removes all shape keys using `bpy.ops.object.shape_key_remove(all=True)`.
2. Removes modifiers not prefixed with `EFit_` and not armatures.
3. Reports how many items were removed.

---

### `efit.reset_defaults` — Reset Defaults

**Class:** `EFIT_OT_reset_defaults` | **Options:** REGISTER, UNDO

Resets all fit sliders to their default values using `property_unset()`. Disabled during an active preview to prevent race conditions with the preview update.

---

## Vertex group list operators

All list operators have `bl_options = {'REGISTER', 'UNDO'}` so adding/removing rows is undoable.

### Offset groups

| Operator | `bl_idname` | Description |
|----------|-------------|-------------|
| Add | `efit.offset_group_add` | Adds a row with `influence = 100`. Disabled during preview. |
| Remove | `efit.offset_group_remove` | Takes `index: IntProperty`, removes the row, refreshes preview if active. |

### Proximity groups

| Operator | `bl_idname` | Description |
|----------|-------------|-------------|
| Add | `efit.proximity_group_add` | Adds a row with default settings. Disabled during preview. |
| Remove | `efit.proximity_group_remove` | Takes `index: IntProperty`, removes the row, refreshes preview if active. |

### Exclusive groups

| Operator | `bl_idname` | Description |
|----------|-------------|-------------|
| Add | `efit.exclusive_group_add` | Adds an empty row. Disabled during preview. |
| Remove | `efit.exclusive_group_remove` | Takes `index: IntProperty`, removes the row. Disabled during preview. |

The panel passes the index when drawing each row's Remove button:
```python
op       = rm_col.operator("efit.exclusive_group_remove", text="", icon='REMOVE')
op.index = i
```

---

## Armature operators

These operators live in `armature_ops.py` and appear in the **Tools** tab.

### `efit.armature_display` — Apply Display Settings

**Class:** `EFIT_OT_armature_display` | **Options:** REGISTER, UNDO

Sets the active armature's `display_type` and `show_in_front` from the panel properties.

**Poll:** Active object must be an armature.

---

### `efit.merge_armatures` — Merge Armatures

**Class:** `EFIT_OT_merge_armatures` | **Options:** REGISTER, UNDO

Merges the "To Merge" armature into the "Base" armature.

**Poll:** Both armatures must be set, different, valid armatures, and Blender must be in Object mode.

**What it does:**

1. **Align (optional):** If `merge_align_first` is True and at least 2 shared bone names exist, translates the donor armature so root bones overlap. Skips alignment when insufficient bone correspondence.

2. **Merge bones (if `merge_bones` is True):**
   - Reads all bone data (head, tail, roll, parent, use_connect) from the donor's edit_bones.
   - Writes bones into the base's edit_bones, transforming positions from donor to base coordinate space.
   - Existing bones (matched case-insensitively) are skipped. New bones are created.
   - Parent relationships are reconstructed.

3. **Reparent meshes:** Child meshes of the donor are reparented to the base, and armature modifiers pointing to the donor are redirected.

4. **Remove donor** (if merge_bones is True).

The operator uses `context.temp_override` to switch between Edit mode and Object mode on specific objects, which is the modern Blender API for mode switching from within an operator.

---

## Mesh operators

These operators live in `mesh_ops.py` and appear in the **Tools** tab.

### `efit.mesh_split` — Split Mesh

**Class:** `EFIT_OT_mesh_split` | **Options:** REGISTER, UNDO

Splits the active mesh into separate objects using one of three methods:

| Mode | `mesh_split_mode` | Description |
|------|-------------------|-------------|
| Loose Parts | `'LOOSE_PARTS'` | One object per disconnected mesh island |
| By Material | `'BY_MATERIAL'` | One object per material slot |
| By Vertex Group | `'BY_VERTEX_GROUP'` | One object for the named group, one for the rest |

**Poll:** Active object must be a mesh. By Vertex Group mode requires a non-empty group name.

---

### `efit.mesh_join` — Join Meshes

**Class:** `EFIT_OT_mesh_join` | **Options:** REGISTER, UNDO

Joins all selected mesh objects into the active object.

**Poll:** At least two mesh objects must be selected.

**Optional merge by distance:** If `mesh_join_merge` is True, coincident vertices within `mesh_join_threshold` are merged after joining using `bmesh.ops.remove_doubles`.

---

## Update operators

### `efit.check_update` — Check for Updates

**Class:** `EFIT_OT_check_update` | **Options:** REGISTER (no UNDO)

**Poll:** Disabled during active preview.

Calls `updater.check_for_update()`, which spawns a background thread that queries the GitHub releases API. See [Updater](Updater).

---

### `efit.download_update` — Download Update

**Class:** `EFIT_OT_download_update` | **Options:** REGISTER

**Poll:** `updater.get_status() == 'available'`

Calls `updater.download_and_prepare()`, which spawns a background thread that streams the release zip to disk with SHA-256 verification.

---

### `efit.install_restart` — Restart and Install

**Class:** `EFIT_OT_install_restart` | **Options:** REGISTER

**Poll:** `updater.get_status() == 'ready'`

Reads the save/reopen preferences, saves the file if requested, then calls `updater.install_and_restart()` which writes a one-shot startup script and relaunches Blender.
