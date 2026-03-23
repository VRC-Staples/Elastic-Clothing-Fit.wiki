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

- `bl_space_type = 'VIEW_3D'` — the panel appears in the 3D viewport.
- `bl_region_type = 'UI'` — in the sidebar (the N panel, opened with N).
- `bl_category` — the tab name, set from the `PANEL_CATEGORY` constant in `state.py`.
- `bl_order = 1` — panels within the same tab are sorted by this value, lower = higher up.

---

## Panel state

Everything in the panel is conditional on two things:

1. **`in_preview`** — whether the add-on is currently in preview mode:
   ```python
   in_preview = bool(state._efit_cache)
   ```

2. **`p.ui_tab`** — which of the three tabs is active (`'FULL'`, `'TOOLS'`, or `'UPDATE'`).

When `in_preview` is True, an alert banner appears at the top:
```python
alert_row       = layout.row()
alert_row.alert = True
alert_row.label(text="Preview Mode — Adjust sliders, then Apply or Cancel", icon='HIDE_OFF')
```

---

## Tab row

```python
row         = layout.row(align=True)
row.enabled = not in_preview
row.prop(p, "ui_tab", expand=True)
```

`expand=True` on an `EnumProperty` renders each item as a button instead of a dropdown. `row.enabled = not in_preview` locks tab switching while a preview is active.

The three tabs are:
- **Fit** (`'FULL'`) — the clothing fitting workflow
- **Tools** (`'TOOLS'`) — armature and mesh utilities
- **Update** (`'UPDATE'`) — update checker

---

## Fit tab

`_full_tab(layout, p, in_preview)` draws the main fitting workflow:

```
_draw_mesh_pickers          Body and clothing eyedroppers
_draw_blocker_warnings      Red alert if shape keys / modifiers exist

use_exclusive_mode toggle   ← Exclusive Vertex Group Mode on/off
_draw_exclusive_mode_warning  (shown when exclusive mode is on)
_draw_exclusive_groups        Groups to Fit list (shown when exclusive mode is on)

_draw_action_buttons        Fit / Remove / Apply / Cancel

show_fit_settings           → _draw_fit_settings
show_shape_preservation     → _draw_shape_preservation (includes proximity falloff)
show_preserve_group         → _draw_preserve_group (hidden in exclusive mode)

show_advanced (master toggle)
  show_displacement_smoothing → _draw_displacement_smoothing
  show_offset_fine_tuning     → _draw_offset_fine_tuning
  show_misc                   → _draw_misc
```

The **Exclusive Vertex Group Mode** toggle sits between the mesh pickers and the action buttons. When enabled, a warning box and the Groups to Fit list appear. The Preserve Group section is hidden in exclusive mode because unselected vertices are completely frozen (no follow step).

---

## Tools tab

`_tools_tab(layout, p)` draws four collapsible sections:

```
"Mesh and armature utilities." label

show_armature_display   → _draw_armature_display
show_merge_armatures    → _draw_merge_armatures
show_mesh_split         → _draw_mesh_split
show_mesh_join          → _draw_mesh_join
```

Each section uses the `_section()` helper for consistent collapsible behavior.

### Armature Display
Display type dropdown (Wire, Solid, B-Bone, etc.) and In Front toggle, with an Apply button.

### Merge Armatures
Base and To Merge armature pickers with auto-population when the section is first expanded (via the `_on_show_merge_armatures` update callback). Merge Bones and Align Before Merge toggles. Merge button.

### Mesh Split
Split mode dropdown (Loose Parts, By Material, By Vertex Group). When By Vertex Group is selected, a text field for the group name appears. Split button.

### Mesh Join
Merge by Distance toggle with threshold slider. Join button.

---

## Update tab

`_draw_update_tab(layout, context)` renders the update status panel. It shows:

**Version header:** Always visible. Shows the addon version (e.g. `v1.0.5`) and Blender version. If the installed build is a nightly, a suffix like `-nightly (2026-03-10) [abc1234]` is appended from the `_nightly.txt` file. The Blender version string and nightly content are cached at module load time — no disk I/O per redraw.

**Developer mode section:** When developer mode is enabled in preferences, the Nightly Dev Build toggle and dev update URL field are shown.

**Status-dependent content:**

| Status | What is shown |
|--------|--------------|
| `'checking'` | "Checking for updates..." spinner |
| `'up_to_date'` | "Up to date." ✓ with Re-check button |
| `'available'` | Version + Download button. If Blender is too old for the update, shows a "Requires Blender X.Y.Z" warning and disables the Download button. |
| `'downloading'` | "Downloading... X%" label |
| `'ready'` | Version downloaded + save/reopen options + Restart and Install button |
| `'error'` | Word-wrapped error message + Try Again button |

Error messages are word-wrapped using `_wrap_text(text, max_chars=40, max_lines=3)`.

---

## Shared drawing helpers

### `_draw_mesh_pickers`

Draws body and clothing object pickers inside a locked box. An onboarding hint ("Pick your avatar body...") appears when neither picker is set. When both point to the same object, an alert appears:

```python
if p.body_obj and p.clothing_obj and p.body_obj == p.clothing_obj:
    col = box.column()
    col.alert = True
    col.label(text="Body and clothing must be different meshes.", icon='ERROR')
```

The alert uses `col = box.column(); col.alert = True` (not `box.box()`) to avoid creating an extra nesting level — established pattern for alert colouring without visual over-indentation.

### `_draw_blocker_warnings`

Uses `_has_blockers_cached` (result cached by `(name, modifier_count, shape_key_count)` key) to avoid scanning modifiers on every redraw. Shows a red alert box with the Clear Blockers button when blockers exist.

### `_draw_action_buttons`

Two states:

- **No preview:** Large Fit button + smaller Remove button (greyed out when no fit data exists).
- **Preview active:** "Preview Active" box with Apply and Cancel buttons side by side.

### `_collapsible` and `_section`

```python
def _collapsible(layout, p, prop_name):
    row = layout.row()
    row.prop(p, prop_name,
             icon='TRIA_DOWN' if getattr(p, prop_name) else 'TRIA_RIGHT',
             emboss=False)
    return getattr(p, prop_name)

def _section(layout, p, prop_name, draw_fn, *args):
    box      = layout.box()
    expanded = _collapsible(box, p, prop_name)
    if expanded:
        draw_fn(box, *args)
```

Every collapsible section follows this pattern. The `*args` forwarding allows each content function to receive its own arguments.

### `_draw_proximity_falloff`

Three states:
1. **Falloff off:** Only the checkbox shown.
2. **On, no per-group tuning (or no groups):** Global Start/End/Curve/Mode controls + tuning checkbox.
3. **On, per-group tuning with ≥1 group:** Per-group rows, each in a sub-box with its own controls. Global controls are hidden.

---

## Module-level caches

`panels.py` maintains several module-level caches to avoid per-draw I/O:

| Cache | Purpose | Updated when |
|-------|---------|-------------|
| `_BLENDER_VERSION_STR` | `"v4.1.0"` format | Once at module load |
| `_nightly_content` | Contents of `_nightly.txt` | Module load + `_refresh_nightly_content()` |
| `_cached_developer_mode` | Preference bool | `_on_developer_mode_update` callback |

`_refresh_nightly_content()` is called at module load, at `register()`, and after download completion. The three-call pattern ensures the cache is always warm.

---

## Layout building reference

| Method | What it does |
|--------|-------------|
| `layout.box()` | Creates a bordered sub-layout |
| `layout.row(align=True)` | Horizontal row; `align=True` removes gaps between widgets |
| `layout.column(align=True)` | Vertical column |
| `layout.separator()` | Adds vertical space |
| `layout.split(factor=0.4)` | Two-column split with left column at 40% |
| `layout.prop(obj, "prop_name")` | Draws a property widget |
| `layout.operator("id.name")` | Draws a button that runs an operator |
| `layout.label(text="...", icon='...')` | Static text label |
| `row.scale_y = 1.5` | Makes the row 1.5× taller |
| `row.scale_y = 0.6` | Makes the row 0.6× shorter (for column headers) |
| `col.alert = True` | Turns the column red (warning style) |
| `box.enabled = False` | Greys out everything inside the box |
