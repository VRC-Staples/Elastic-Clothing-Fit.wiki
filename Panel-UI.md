# Panels: why is Fit Clothing gray?

> The code examples linked to [`8703a75`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/tree/8703a75f6d1c2428a0319d0dfc844d065dfcd23d) describe that Classic snapshot. See [the nightly guide](Home#curious-about-the-code) for current code paths.

You want to fit just the cuff of a jacket. You turn on Exclusive Vertex Group Mode. Preserve Group disappears, Add Group works, but Fit Clothing stays gray. These three results come from different lines of Python.

In the 3D Viewport, press N to open the Sidebar. Choose .Staples. ECF → Elastic Clothing Fit → Fit. Use a copy of the scene from [First Fit](First-Fit). `SVRC_PT_elastic_fit` sets the panel location and reads `PANEL_CATEGORY` <sup>[README.md:45](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/README.md#L45-L49) · [panels.py:447](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L447-L458) · [state.py:4](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L4)</sup>.

| What you see | Where to look first | Source |
|---|---|---|
| Hidden: no Preserve Group section | `_full_tab` skips the call that draws it in Exclusive mode. | [panels.py:422](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L422-L438) |
| Visible but locked: gray group name | `_draw_exclusive_groups` disables the column during Preview. | [panels.py:295](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L295-L314) |
| Blocked: gray Fit Clothing | `EFIT_OT_fit.poll` needs an existing group, not just a row. | [operators.py:18](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L18-L28) |
| Rejected: Fit Clothing runs but reports an error | `EFIT_OT_fit.execute` inspects the active View Layer and the clothing for blockers. | [operators.py:30](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L30-L58) |

## Fit tab

In [the nightly Fit tab](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/panels.py#L426-L472), choose [Constrained](Constrained-Fit) to reveal the gap and group controls. **Check Pose** and **Create Corrective Copy** appear only outside Preview. For [individual bows](Avatar-Tools#keep-a-bow-from-flattening), choose Classic with Exclusive off. The original Classic layout follows below.

Blender calls `SVRC_PT_elastic_fit.draw` to describe the controls. `context` tells it which scene the user sees. `p` is that scene's set of properties. `register` attaches it to `Scene.efit_props` <sup>[__init__.py:187](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L187-L190) · [panels.py:455](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L455-L459)</sup>.

```python
layout = self.layout
p = context.scene.efit_props
live = fit_session.current(context)
in_preview = live is not None
```

`layout` arranges rows, columns and boxes. A `prop` call binds a control to a named property. An `operator` call draws a button for a command. Neither call starts a fit. Compare the switch in `_full_tab` with the button in `_draw_action_buttons` <sup>[panels.py:417](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L417-L430) · [L103](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L103-L110)</sup>.

```python
row.prop(p, "use_exclusive_mode", toggle=True, icon="GROUP_VERTEX")
```

```python
fit_row.operator("efit.fit", icon="CHECKMARK")
```

```mermaid
%%{init: {"theme":"base","themeVariables":{"actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","actorLineColor":"#8b949e","signalColor":"#8b949e","signalTextColor":"#e6edf3"}}}%%
sequenceDiagram
    autonumber
    participant User
    participant Blender
    participant Scene as Scene properties
    participant Panel as Fit panel
    participant Fit as Fit operator
    User->>Blender: Turn on Exclusive mode
    Blender->>Scene: Set use_exclusive_mode
    Scene->>Scene: Set fit_mode to EXCLUSIVE
    Blender->>Panel: Draw again
    Panel->>Scene: Read fit_mode
    Panel-->>Blender: Show Groups to Fit and the Fit button
    Blender->>Fit: poll(context)
    Fit-->>Blender: False until a listed group exists
```
<!-- Sources: elastic_fit/properties.py:17-18, elastic_fit/properties.py:313-332, elastic_fit/panels.py:417-430, elastic_fit/operators.py:18-28 -->

`ui_tab` selects Fit (`FULL`), Tools (`TOOLS`) or Update (`UPDATE`). `fit_mode` selects a fitting method within Fit. Switching tabs does not clear the mode. `suite_ux_tabs.py` exercises both values independently <sup>[panels.py:482](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L482-L493) · [suite_ux_tabs.py:70](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_ux_tabs.py#L70-L119)</sup>.

### Select Meshes

A mesh consists of points, edges and faces. A vertex is one point. A vertex group names points on one mesh. A weight tells Blender how strongly each point belongs to the group.

1. Set Body to the avatar mesh, not its skeleton.
2. Set Clothing to a different mesh, such as the jacket.
3. Include both objects in the active View Layer, the objects available in this view.
4. Choose a fitting method below.

| Goal | Before Fit Clothing | Source |
|---|---|---|
| Fit the whole jacket | Leave Exclusive mode off and Preserve Group → Group empty. | [pipeline.py:156](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L156-L171) |
| Let the zipper follow nearby fabric | Leave Exclusive mode off. Choose the zipper under Preserve Group → Group. Adjust Follow Strength. | [panels.py:199](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L199-L210) · [deformation.py:251](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L251-L256) |
| Fit only the cuff | Turn on Exclusive Vertex Group Mode. Under Groups to Fit, add the existing cuff group. Look directly below the switch, not under Advanced Settings. | [panels.py:417](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L417-L430) · [operators.py:21](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L21-L27) |

`_draw_mesh_pickers` shows a check mark when both fields contain an object. It still warns if both name the same object. The mark does not mean that `poll` or `execute` will accept them <sup>[panels.py:55](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L55-L68) · [operators.py:18](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L18-L49)</sup>.

In Exclusive mode, `_efit_classify_vertices` fits only vertices with positive weight in a listed group. Separate smoothing modifiers can still move other points. To keep those points fixed, set Shape Preservation → Elastic Iterations to 0. Leave Advanced Settings → Displacement Smoothing → Laplacian Smooth off. `PreviewSmoothing._create` uses a preserve name, not the exclusive list <sup>[pipeline.py:139](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L139-L155) · [fit_session.py:93](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L93-L94) · [preview_smoothing.py:73](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L73-L115)</sup>.

### Edit a group list

Add Group creates a row in the scene, not a vertex group on the jacket. Type part of the name and choose a match. The minus button removes only that row. During Preview, the panel locks the names and list buttons. To change the list without keeping the fit, click Cancel first <sup>[properties.py:52](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L52-L70) · [operators.py:260](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L260-L366)</sup>.

| List | What stays editable during Preview | Source |
|---|---|---|
| Exclusive Vertex Group Mode → Groups to Fit | Influence changes the gap, not which vertices qualify. | [panels.py:295](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L295-L314) |
| Advanced Settings → Offset Fine Tuning | In a full fit, Influence above 100% adds space for a positive starting Offset. Exclusive mode uses Groups to Fit instead. | [panels.py:225](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L225-L244) · [deformation.py:282](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L282-L293) |
| Shape Preservation → Proximity Falloff → Tune Per Group | Each row has its own distance mode, start, end and curve. | [panels.py:146](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L146-L189) |

Follow the minus button in `_draw_exclusive_groups`. `enumerate` supplies the current row number `i`. The panel puts that number on the command. The [remove operator](Operators#vertex-group-list-operators) receives it as `self.index` <sup>[panels.py:301](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L301-L311) · [operators.py:347](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L347-L366)</sup>.

```python
rm_col = row.column()
rm_col.enabled = not in_preview
op = rm_col.operator("efit.exclusive_group_remove", text="", icon="REMOVE")
op.index = i
```

### Try a panel change: explain an empty list

Suppose you want the panel to explain what Add Group does. In a practice checkout, add these lines after the Groups to Fit label in `_draw_exclusive_groups`. Keep the existing header and button code. This example changes guidance, not the rules for fitting <sup>[panels.py:295](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L295-L314)</sup>.

```python
if not p.exclusive_groups:
    layout.label(text="Add a row, then choose a clothing group.", icon="INFO")
```

For a focused test, use `Mock` and `_labels` from `suite_ux_tabs.py`. Add this example after `_labels` in the disposable test scene. `Mock` records layout calls without a window. The test asks whether the user gets the hint, not how many columns exist <sup>[suite_ux_tabs.py:137](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_ux_tabs.py#L137-L155) · [L169](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_ux_tabs.py#L169-L174)</sup>.

```python
for has_row in (False, True):
    if has_row:
        p.exclusive_groups.add()
    layout = Mock()
    panels._draw_exclusive_groups(layout, p, in_preview=False)
    hint = any("choose a clothing group" in text for text in _labels(layout, icon="INFO"))
    _assert_equal(hint, not has_row, f"empty list guidance with has_row={has_row}")
p.exclusive_groups.clear()
```

From the repository root, run this with `blender` on your PATH. The offline entry loads the checkout, not the installed add-on. Run the example before and after the panel change. Expect the empty case to fail first, then both cases to pass <sup>[check_project_contracts.py:66](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L66-L92) · [_offline_entry.py:15](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/_offline_entry.py#L15-L45)</sup>.

```sh
blender --background --factory-startup --disable-autoexec --offline-mode --threads 2 --python-exit-code 1 --python tests/blender_suites/_offline_entry.py -- . suite_ux_tabs.py
```

Question: After Add Group, the hint vanishes but Fit Clothing stays gray. Did the change fail?

Answer: No. The new hint tests whether a row exists. `poll` looks up its name on the clothing. Select the cuff in that row. With valid meshes and no other Preview, Fit Clothing becomes available <sup>[operators.py:18](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L18-L28) · [suite_fit_pipeline.py:357](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L357-L373)</sup>.

### Blockers Detected

A shape key stores another shape for this mesh. A modifier is an effect on an object. `_draw_blocker_warnings`, Fit and Clear Blockers all ask `fit_blockers` about the clothing. The warning does not disable Fit. `execute` rejects the request before preparation <sup>[fit_session.py:57](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L57-L61) · [panels.py:71](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L71-L89) · [operators.py:51](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L51-L58)</sup>.

Save a separate copy before using Clear Blockers. It deletes all clothing shape keys and every blocking modifier without applying their effects. The warning names at most three modifiers. Inspect the complete list first <sup>[operators.py:173](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L173-L203)</sup>.

```mermaid
flowchart TD
    A[Clothing modifier] --> B{Armature?}
    B -->|Yes| C[Keep it]
    B -->|No| D{Recognized smoothing name and type?}
    D -->|No| E[Fit blocker]
    D -->|Yes| F{Replace Previous?}
    F -->|On| G[Remove after Preview setup succeeds]
    F -->|Off| H[Stop at startup]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/fit_session.py:57-68, elastic_fit/fit_session.py:89-98, elastic_fit/preview_smoothing.py:36-52, elastic_fit/preview_smoothing.py:117-120 -->

`is_previous_smoothing` accepts `EFit_Smooth` with `CORRECTIVE_SMOOTH` and `EFit_Laplacian` with `LAPLACIANSMOOTH`. Generated names use `EFit_Preview_Smooth_` or `EFit_Preview_Laplacian_` plus a complete lowercase UUID4 in hexadecimal. An `EFit_` prefix alone does not qualify. Advanced Settings → Reset & Cleanup → Replace Previous starts on <sup>[state.py:6](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L6) · [preview_smoothing.py:10](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L10-L12) · [L36](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L36-L52) · [properties.py:438](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L438-L442)</sup>.

### Preview Active

After Fit Clothing succeeds, `EFIT_OT_fit.execute` opens Fit Settings and Advanced Settings. Keep the jacket in Object Mode for live position changes. Try Offset to change the gap. For the ranges and callbacks, see [Properties](Properties) <sup>[operators.py:68](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L68-L81) · [preview.py:32](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L32-L45)</sup>.

```mermaid
flowchart LR
    A[Fit Clothing] --> B[Preview Active]
    B -->|Apply| C[Keep fit and bake smoothing]
    B -->|Cancel| D[Restore starting positions]
    C -->|Remove Fit| D
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/panels.py:91-110, elastic_fit/fit_session.py:276-300, elastic_fit/fit_session.py:315-341 -->

Apply and Cancel both end Preview and return to full fitting. Turn Exclusive mode on again for another cuff-only fit. Cancel removes Preview smoothing but does not recover deleted blockers or previous smoothing. Remove Fit restores saved positions without deleting modifiers. Keep the mesh data name, vertex order and connections intact <sup>[fit_session.py:192](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L192-L203) · [saved_fit.py:148](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L148-L164) · [L177](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L177-L189) · [suite_fit_pipeline.py:927](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L927-L934)</sup>.

If “Preview smoothing changed.” appears, `draw` locks setup and sliders but leaves Apply and Cancel available. Click either to see the expected name. If another modifier occupies that name, rename it first. Restore the original modifier's name. If you lost the original, undo back to before Fit. A replacement with the same name may fail the identity test in `resolve` <sup>[panels.py:411](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L411-L434) · [L462](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L462-L475) · [preview_smoothing.py:19](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L19-L33) · [L60](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L60-L71)</sup>.

## Tools tab

The nightly adds [avatar editing and FBX export](Avatar-Tools) below the four original sections. See [`_tools_tab`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/panels.py#L301-L308).

Finish [Preview](Live-Preview) before switching tabs. `_tools_tab` uses the active object, your selection or its own fields. The active object is the main object in the selection. Body and Clothing do not select targets for [Tools](Tools) <sup>[panels.py:251](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L251-L293) · [L482](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L482-L493)</sup>.

Save a separate copy before splitting or joining meshes. Changes to vertex order or connections can prevent Remove Fit <sup>[saved_fit.py:177](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L177-L189)</sup>.

| Section | Input and action | Source |
|---|---|---|
| Armature Display | Make the armature (skeleton) active. Choose Display As and In Front, then Apply Display Settings. | [armature_ops.py:34](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L34-L50) |
| Merge Armatures | In Object Mode, choose two different armatures. Base stays. Merge Bones removes To Merge. | [armature_ops.py:53](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L53-L70) · [L143](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L143-L163) |
| Mesh Split | Select only the jacket. Choose Loose Parts, By Material or By Vertex Group. The last choice needs an existing group in Group. | [mesh_ops.py:27](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L27-L91) |
| Mesh Join | Select at least two meshes. Make the one to keep active. Merge by Distance combines nearby vertices. | [mesh_ops.py:94](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L94-L135) |

## Update tab

`_draw_update_tab` starts with the installed add-on and Blender versions. Check for Updates, the refresh icon, Re-check and Try Again all call `efit.check_update`. An incompatible release shows the required Blender version and disables Download <sup>[panels.py:317](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L317-L387) · [operators.py:369](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L369-L383) · [updater.py:108](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L108-L113)</sup>.

Read the version marked as downloaded before Restart and Install. `get_state` separates the latest discovery, active transfer and install candidate. For example, the panel test shows version 9.0.0 at 42% while 9.1.0 is available. It offers no second download <sup>[updater.py:64](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L64-L82) · [L209](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L209-L213) · [suite_ux_tabs.py:184](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_ux_tabs.py#L184-L195)</sup>.

Save an untitled file yourself before restarting. For a named file, choose whether to reopen it. The save option appears only for unsaved changes <sup>[panels.py:389](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L389-L400) · [operators.py:415](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L415-L421)</sup>.

## Related pages

Continue to [Properties](Properties) to trace a switch or [Operators](Operators) to trace a button. See [Troubleshooting](Troubleshooting) for recovery and [Updater](Updater) for release selection.
