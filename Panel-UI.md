# Panel UI

The sidebar panel is defined in `panels.py` as a single class: `SVRC_PT_elastic_fit`. This page explains how the panel is structured, how it responds to add-on state, and the patterns used to build Blender UI layout.

---

## Panel registration

```python
class SVRC_PT_elastic_fit(Panel):
    bl_label       = "Elastic Clothing Fit"
    bl_idname      = "SVRC_PT_elastic_fit"
    bl_space_type  = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category    = PANEL_CATEGORY    # ".Staples. ECF"
    bl_order       = 1
```

- `bl_space_type = 'VIEW_3D'` - the panel appears in the 3D viewport.
- `bl_region_type = 'UI'` - in the sidebar (the N panel, opened with N).
- `bl_category` - the tab name. Set from the `PANEL_CATEGORY` constant in `state.py` so it matches across all files.
- `bl_order = 1` - panels within the same tab are sorted by this value, lower = higher up.

---

## Panel state

Everything in the panel is conditional on two things:

1. **`in_preview`** - whether the add-on is currently in preview mode:
   ```python
   in_preview = bool(state._efit_cache)
   ```

2. **`s`** - the updater status dict:
   ```python
   s = updater.get_state()
   ```

Many UI elements are locked or hidden based on these values, described in the sections below.

---

## Section 1 - Mesh selection

```python
box         = layout.box()
box.enabled = not in_preview       # locked while a preview is active
box.label(text="Select Meshes", icon='MESH_DATA')
box.prop(p, "body_obj",     icon='OUTLINER_OB_MESH')
box.prop(p, "clothing_obj", icon='MATCLOTH')
```

`box.enabled = False` greys out every widget inside the box. During preview, the mesh selection is locked so the user cannot accidentally switch to a different object mid-fit.

`box.prop(p, "body_obj")` draws the `body_obj` PointerProperty from `EFitProperties`. Because `body_obj` is a `PointerProperty(type=bpy.types.Object, poll=_mesh_poll)`, Blender automatically shows an eyedropper that is restricted to mesh objects.

---

## Section 2 - Blocker warnings

```python
if p.clothing_obj and p.clothing_obj.type == 'MESH':
    has_sk, blocker_mods = _has_blockers(p.clothing_obj)
    if has_sk or blocker_mods:
        warn_box       = layout.box()
        warn_box.alert = True            # turns the box red
        warn_box.label(text="Blockers Detected", icon='ERROR')
        ...
        warn_box.operator("efit.clear_blockers", icon='TRASH')
```

`box.alert = True` is Blender's built-in red-highlight style for warning boxes. The box only appears when blockers exist. `_has_blockers()` is the same function used in the fitting operator - the panel just uses it to show a warning early.

---

## Section 3 - Fit mode toggle

```python
mode_row         = layout.row(align=True)
mode_row.enabled = not in_preview
mode_row.prop(p, "fit_mode", expand=True)
```

`expand=True` on an `EnumProperty` renders the options as individual buttons instead of a dropdown. `mode_row.enabled = not in_preview` locks the toggle during preview - you cannot switch fit modes while fitting is in progress.

When EXCLUSIVE mode is active, an alert box appears below the toggle:

```python
if p.fit_mode == 'EXCLUSIVE':
    warn       = layout.box()
    warn.alert = True
    warn.label(text="Exclusive mode: only selected vertex groups will be fitted.", icon='ERROR')
    warn.label(text="Fit mode resets to Full Mesh Fit after Apply or Cancel.")
```

---

## Section 4 - Action buttons

The button set changes completely depending on whether a preview is active:

### No preview active

```python
row         = layout.row(align=True)
row.scale_y = 1.5                    # makes the buttons taller
row.operator("efit.fit",    icon='CHECKMARK')
row.operator("efit.remove", icon='X')
```

`row(align=True)` makes buttons share a border (no gap between them). `scale_y = 1.5` makes the row 1.5x the standard height.

### Preview active

```python
box = layout.box()
box.label(text="Preview Active", icon='HIDE_OFF')
box.label(text="Adjust sliders to see changes live.")
row          = box.row(align=True)
row.scale_y  = 1.5
row.operator("efit.preview_apply",  icon='CHECKMARK', text="Apply")
row.operator("efit.preview_cancel", icon='CANCEL',    text="Cancel")
```

The text label above the buttons reminds the user they are in preview mode.

---

## Section 5 - Advanced Settings (collapsible)

```python
box = layout.box()
row = box.row()
row.prop(p, "show_advanced",
         icon='TRIA_DOWN' if p.show_advanced else 'TRIA_RIGHT',
         emboss=False)
```

`show_advanced` is a `BoolProperty`. `emboss=False` removes the button border so it looks like a clickable label with an arrow icon. The icon switches between `TRIA_RIGHT` (collapsed) and `TRIA_DOWN` (expanded) to give a visual cue.

```python
if p.show_advanced:
    # ... draw all the advanced content ...
```

The body of the advanced section is only drawn when the property is True. This is the standard Blender collapsible section pattern.

### Preview lock note

```python
if in_preview:
    note = box.row()
    note.label(text="Some options are locked during preview.", icon='INFO')
```

Shown once at the top of Advanced Settings when a preview is active, replacing the previous pattern of repeating this message next to every locked control.

### Exclusive Groups list (EVGF mode only)

```python
if p.fit_mode == 'EXCLUSIVE':
    sub = box.box()
    sub.label(text="Groups to Fit", icon='GROUP_VERTEX')
    for i, eg in enumerate(p.exclusive_groups):
        row = sub.row(align=True)
        name_col         = row.column()
        name_col.enabled = not in_preview   # lock name + remove during preview
        name_col.prop(eg, "group_name", text="")
        row.prop(eg, "influence", text="")  # influence stays live during preview
        rm_col         = row.column()
        rm_col.enabled = not in_preview
        op             = rm_col.operator("efit.exclusive_group_remove", text="", icon='REMOVE')
        op.index       = i                  # pass the row index to the operator
```

The `row.column()` pattern is used to lock only part of a row. The full row cannot be disabled without also disabling the influence slider (which must stay live). Using separate column objects inside the row lets each part be independently enabled/disabled.

`op.index = i` sets the `index` property on the operator *before* it runs. This is how Blender passes parameters to operators from the UI - you get the operator reference back from `.operator()` and set properties on it.

### Offset Fine Tuning (Full Mesh Fit mode only)

```python
if p.fit_mode == 'FULL':
    col.label(text="Offset Fine Tuning:")
    if p.offset_groups:
        header = col.row(align=True)
        header.scale_y = 0.6           # shorter row for the header labels
        header.label(text="Vertex Group")
        header.label(text="Influence")
    for i, og in enumerate(p.offset_groups):
        row = col.row(align=True)
        row.prop(og, "group_name", text="")
        row.prop(og, "influence", text="")
        op       = row.operator("efit.offset_group_remove", text="", icon='REMOVE')
        op.index = i
    col.operator("efit.offset_group_add", text="Add Group", icon='ADD')
```

Column headers are only drawn when entries exist (`if p.offset_groups:`). `scale_y = 0.6` makes the header row shorter than a standard row to avoid taking too much vertical space.

### Misc row

```python
box.separator()
row = box.row()
row.prop(p, "cleanup")
row.operator("efit.reset_defaults", icon='LOOP_BACK')
```

`row.prop()` and `row.operator()` on the same row places them side by side.

---

## Section 6 - Updates

The update section has six possible states. Each is rendered differently based on `s['status']`:

| Status | What is shown |
|--------|--------------|
| `'checking'` | "Checking for updates..." label |
| `'up_to_date'` | "Up to date." + a small Re-check button icon |
| `'available'` | Version number + Download button + Re-check button |
| `'downloading'` | "Downloading... X%" label (no button - can't cancel) |
| `'ready'` | Version downloaded + save/reopen options + Restart button |
| `'error'` | Wrapped error message + Try Again button |

The `ready` state is the most complex:

```python
elif s['status'] == 'ready':
    upd.label(text=f"{s['tag']} downloaded.", icon='INFO')
    has_filepath = bool(bpy.data.filepath)
    if has_filepath:
        if bpy.data.is_dirty:
            upd.prop(p, "update_save_file")    # only shown if there are unsaved changes
        upd.prop(p, "update_reopen_file")
    else:
        warn = upd.box()
        warn.alert = True
        warn.label(text="File not saved - save manually", icon='ERROR')
        warn.label(text="before restarting to keep your work.")
    upd.operator("efit.install_restart", text="Restart and Install", icon='LOOP_BACK')
```

`bpy.data.filepath` is empty if the file has never been saved. In that case, the save checkbox is replaced with a prominent warning instead. The "Save current file" checkbox is only shown when `bpy.data.is_dirty` - if there are no unsaved changes, there's nothing to save.

### Error text wrapping

The error message from the updater can be long. `_wrap_text()` at the top of `panels.py` breaks it into lines:

```python
def _wrap_text(text, max_chars=40, max_lines=3):
    words = text.split()
    lines = []
    current = ""
    for word in words:
        if current and len(current) + 1 + len(word) > max_chars:
            lines.append(current)
            if len(lines) == max_lines:
                return lines   # stop early if at line limit
            current = word
        else:
            current = (current + " " + word).strip()
    if current and len(lines) < max_lines:
        lines.append(current)
    return lines
```

### Dev mode box

```python
addon_prefs = context.preferences.addons.get(__package__)
dev_mode    = addon_prefs.preferences.dev_update_testing if addon_prefs else False

if dev_mode:
    dev_box       = upd.box()
    dev_box.alert = True
    dev_box.label(text="Dev mode: install uses local file only", icon='ERROR')
    zip_row = dev_box.row(align=True)
    zip_row.prop(p, "dev_local_zip", text="Local Zip")
    zip_row.operator("efit.browse_local_zip", text="", icon='FILE_FOLDER')
    dev_box.prop(p, "dev_override_newer")
    dev_box.prop(p, "dev_override_uptodate")
```

`context.preferences.addons.get(__package__)` retrieves the add-on preferences by the package name. The `if addon_prefs else False` guard handles the case where the add-on is not yet fully registered.

---

## Layout building reference

| Method | What it does |
|--------|-------------|
| `layout.box()` | Creates a bordered sub-layout |
| `layout.row(align=True)` | Horizontal row; `align=True` removes gaps between widgets |
| `layout.column(align=True)` | Vertical column |
| `layout.separator()` | Adds vertical space |
| `layout.prop(obj, "prop_name")` | Draws a property widget |
| `layout.operator("id.name")` | Draws a button that runs an operator |
| `layout.label(text="...", icon='...')` | Static text label |
| `row.scale_y = 1.5` | Makes the row 1.5x taller |
| `row.scale_y = 0.6` | Makes the row 0.6x shorter (for column headers) |
| `box.alert = True` | Turns the box red (warning style) |
| `box.enabled = False` | Greys out everything inside the box |
