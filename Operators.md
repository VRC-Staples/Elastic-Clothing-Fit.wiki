# Operators

Every button in the add-on panel corresponds to a Blender *operator*. This page documents all operators: their `bl_idname`, when they are available, and what they do.

---

## What is an operator?

In Blender, an operator is a unit of work that:
- Can be registered as undoable (via `bl_options = {'REGISTER', 'UNDO'}`)
- Has a `poll()` class method that returns `True` or `False` - if `False`, the button is greyed out
- Has an `execute()` method that does the work and returns `{'FINISHED'}` or `{'CANCELLED'}`

Example - the simplest operator in this add-on:

```python
class EFIT_OT_offset_group_add(Operator):
    bl_idname = "efit.offset_group_add"
    bl_label  = "Add Offset Group"
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        item           = context.scene.efit_props.offset_groups.add()
        item.influence = 100
        return {'FINISHED'}
```

No `poll()` means the button is always enabled. `bl_options = {'REGISTER', 'UNDO'}` means the action can be undone with Ctrl+Z.

---

## Fitting operators

### `efit.fit` - Fit Clothing

**Class:** `EFIT_OT_fit`
**Label:** Fit Clothing
**Options:** REGISTER, UNDO

The main operator. Runs the full fitting pipeline and enters preview mode.

**Poll conditions (button is greyed out when any of these are true):**
- No clothing object selected
- No body object selected
- Clothing and body are the same object
- A preview is already active (`state._efit_cache` is non-empty)
- Fit mode is EXCLUSIVE and no valid vertex groups are in the Groups to Fit list

When the last condition is true, `cls.poll_message_set()` sets the tooltip shown when hovering the greyed-out button:

```python
cls.poll_message_set(
    "Add at least one vertex group to 'Groups to Fit' "
    "(under Advanced Settings) before fitting."
)
```

`poll_message_set()` is available in Blender 3.0+. In older versions the button would still grey out but the tooltip would be generic.

**What it does:** See [Fitting Pipeline](https://github.com/VRC-Staples/Elastic-Clothing-Fit/wiki/Fitting-Pipeline) for the full step-by-step walkthrough.

---

### `efit.preview_apply` - Apply Fit

**Class:** `EFIT_OT_preview_apply`
**Label:** Apply Fit
**Options:** REGISTER, UNDO

Finalizes the fit by baking preview modifiers into the mesh.

**Poll:** Only available when `state._efit_cache` is non-empty (i.e., a preview is active).

**What it does, in order:**

1. **Applies the corrective smooth modifier** (`EFit_Smooth`) if it exists. `modifier_apply` bakes the modifier effect into the mesh vertex positions and then removes the modifier.

2. **Symmetrize** (if `p.post_symmetrize` is True). Enters Edit Mode, selects all non-preserved vertices, calls `bpy.ops.mesh.symmetrize(direction=p.symmetrize_axis)`, then returns to Object Mode.

3. **Applies the Laplacian smooth modifier** (`EFit_Laplacian`) if it exists.

4. **Restores UVs** if they were saved.

5. **Clears the cache** (`state._efit_cache.clear()`) to exit preview mode. Note: `state._efit_originals` is *not* cleared - the saved original positions remain so that Remove Fit can still restore the mesh.

6. **Resets fit mode** to `'FULL'`.

---

### `efit.preview_cancel` - Cancel Fit

**Class:** `EFIT_OT_preview_cancel`
**Label:** Cancel Fit
**Options:** REGISTER, UNDO

Discards the fit and restores the clothing to its pre-fit state.

**Poll:** Only available when `state._efit_cache` is non-empty.

**What it does:**

1. Removes preview modifiers (`EFit_Smooth`, `EFit_Laplacian`).
2. Restores vertex positions from `all_originals` in the cache (not the flat array - it uses the `dict { index: Vector }` form for speed).
3. Clears both `state._efit_cache` and `state._efit_originals` (and the custom property on the object). Both are cleared because the mesh is back to its original state - there is nothing to remove.
4. Resets fit mode to `'FULL'`.

---

### `efit.remove` - Remove Fit

**Class:** `EFIT_OT_remove`
**Label:** Remove Fit
**Options:** REGISTER, UNDO

Removes all fit data and restores the original mesh. This works even after the fit has been applied, as long as the user has not closed and reopened Blender without the custom property being saved.

**Poll:** Available whenever a clothing object is selected.

**What it does:**

Calls `_remove_efit(cloth)` from `state.py`:

```python
def _remove_efit(obj):
    _efit_cache.clear()

    for m in [m for m in obj.modifiers if m.name.startswith(EFIT_PREFIX)]:
        obj.modifiers.remove(m)

    # Try module dict first (reliable in current session)
    flat = _efit_originals.pop(obj.name, None)
    if flat is None:
        flat = obj.get("_efit_originals")   # fall back to custom property

    if "_efit_originals" in obj:
        del obj["_efit_originals"]

    if flat is not None:
        for vi in range(len(obj.data.vertices)):
            idx = vi * 3
            if idx + 2 < len(flat):
                obj.data.vertices[vi].co = mathutils.Vector((flat[idx], flat[idx+1], flat[idx+2]))
        obj.data.update()
```

After `_remove_efit` returns, the operator also scans the scene for and removes any orphaned `EFit_Proxy` objects:

```python
for obj in list(bpy.data.objects):
    if obj.name.startswith(f"{EFIT_PREFIX}Proxy"):
        bpy.data.objects.remove(obj, do_unlink=True)
```

This is done in `EFIT_OT_remove.execute()`, not inside `_remove_efit` itself.

---

## Utility operators

### `efit.clear_blockers` - Clear Blockers

**Class:** `EFIT_OT_clear_blockers`
**Label:** Clear Blockers
**Options:** REGISTER, UNDO

Removes shape keys and non-EFit, non-armature modifiers from the clothing so the fit can run.

**Poll:** Available when a clothing mesh is selected.

**What it does:**

1. Removes all shape keys using `bpy.ops.object.shape_key_remove(all=True)`. Using the operator (rather than deleting key_blocks directly) is required because Blender handles the Basis key specially.

2. Removes modifiers that are not prefixed with `EFit_` and are not armatures:
   ```python
   non_efit = [m for m in cloth.modifiers
               if not m.name.startswith(EFIT_PREFIX) and m.type != 'ARMATURE']
   for m in non_efit:
       cloth.modifiers.remove(m)
   ```

3. Reports how many items were removed, or "Nothing to remove" if the mesh was already clean.

---

### `efit.reset_defaults` - Reset Defaults

**Class:** `EFIT_OT_reset_defaults`
**Label:** Reset Defaults
**Options:** REGISTER, UNDO

Resets all fit sliders to their default values as defined in `properties.py`.

**What it does:**

```python
for prop_name in ('fit_amount', 'offset', 'proxy_triangles', ...):
    p.property_unset(prop_name)
```

`property_unset()` is Blender's API for resetting a property to its default value. After resetting, if a preview is active, `_efit_preview_update(context)` is called to refresh the 3D view.

---

## Vertex group list operators

All four operators that manage the exclusive groups and offset groups lists follow the same simple pattern. They have `bl_options = {'REGISTER', 'UNDO'}` so adding/removing rows is undoable.

### `efit.exclusive_group_add`
Adds an empty row to `p.exclusive_groups`. Disabled during an active preview so the list cannot change while a fit is in progress.

### `efit.exclusive_group_remove`
Takes an `index: IntProperty()` and removes `p.exclusive_groups[index]`. The panel passes the index when drawing the Remove button for each row:
```python
op       = rm_col.operator("efit.exclusive_group_remove", text="", icon='REMOVE')
op.index = i
```
Also disabled during preview.

### `efit.offset_group_add`
Adds a row to `p.offset_groups` with `influence = 100`.

### `efit.offset_group_remove`
Takes `index: IntProperty()`, removes the row, then if a preview is active, calls `_efit_preview_update(context)` to refresh.

---

## Update operators

### `efit.check_update` - Check for Updates

**Class:** `EFIT_OT_check_update`
**Label:** Check for Updates
**Options:** REGISTER (no UNDO - network activity is not undoable)

**Poll:** Disabled during an active preview (to avoid starting a network request mid-fit).

**What it does:** Calls `updater.check_for_update()`, which spawns a background thread that queries the GitHub releases API. The panel re-renders as the status changes. See [Updater](https://github.com/VRC-Staples/Elastic-Clothing-Fit/wiki/Updater).

---

### `efit.download_update` - Download Update

**Class:** `EFIT_OT_download_update`
**Label:** Download Update
**Options:** REGISTER

**Poll:** `updater.get_state()['status'] == 'available'`

**What it does:** Calls `updater.download_and_prepare()`, which spawns a background thread that streams the release zip to a local cache directory.

---

### `efit.install_restart` - Restart and Install

**Class:** `EFIT_OT_install_restart`
**Label:** Restart and Install
**Options:** REGISTER

**Poll:** `updater.get_state()['status'] == 'ready'`

**What it does:**

```python
def execute(self, context):
    p = context.scene.efit_props
    if p.update_save_file and bpy.data.filepath and bpy.data.is_dirty:
        bpy.ops.wm.save_mainfile()
    reopen = bpy.data.filepath if (bpy.data.filepath and p.update_reopen_file) else ''
    updater.install_and_restart(reopen_filepath=reopen)
    return {'FINISHED'}
```

Reads `update_save_file` and `update_reopen_file` from the scene properties (which are shown as inline checkboxes in the panel). Saves the file if requested and the file has unsaved changes, then calls `updater.install_and_restart()`.

---

### `efit.browse_local_zip` - Browse for Zip

**Class:** `EFIT_OT_browse_local_zip`
**Label:** Browse for Zip
**Options:** REGISTER

A file-browser operator only visible in developer testing mode. Uses Blender's modal file selector:

```python
filepath:    StringProperty(subtype='FILE_PATH')
filter_glob: StringProperty(default="*.zip", options={'HIDDEN'})

def invoke(self, context, event):
    context.window_manager.fileselect_add(self)
    return {'RUNNING_MODAL'}   # hand control to the file browser

def execute(self, context):
    context.scene.efit_props.dev_local_zip = self.filepath
    return {'FINISHED'}
```

`invoke()` opens the file browser. When the user selects a file, Blender calls `execute()` with `self.filepath` set to the selected path. `filter_glob` restricts the browser to show only `.zip` files (the `options={'HIDDEN'}` flag prevents the property from appearing in operator redo panels).
