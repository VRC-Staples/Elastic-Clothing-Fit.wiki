# Operators: trace a button to its command

> The code examples linked to [`8703a75`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/tree/8703a75f6d1c2428a0319d0dfc844d065dfcd23d) describe that Classic snapshot. See [the nightly guide](Home#curious-about-the-code) for current code paths.

You add a cuff under Groups to Fit. Fit Clothing becomes available, but clicking it reports that the jacket is outside the active View Layer. Did the button run? Yes. Blender asked two different questions: “Can I offer this command?” and “Can I safely change this mesh?”

An operator is a command Blender can run. `register` registers the operator classes. `_draw_action_buttons` requests a button by its `bl_idname`, not its label <sup>[__init__.py:112](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L112-L134) · [L187](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L187-L190) · [panels.py:103](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L103-L110) · [operators.py:11](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L11-L18)</sup>.

```python
fit_row.operator("efit.fit", icon="CHECKMARK")
```

```python
class EFIT_OT_fit(Operator):
    bl_idname = "efit.fit"
    bl_label = "Fit Clothing"
    bl_description = "Fit the clothing to the body with a smooth, elastic result"
    bl_options = {"REGISTER", "UNDO"}
```

`bpy.ops.efit.fit` is the Python entry point for that ID. `context` supplies the scene, active View Layer and selection. `poll(context)` decides availability. `execute(context)` attempts the work. `self.report` gives the user a message <sup>[operators.py:18](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L18-L81)</sup>.

```mermaid
%%{init: {"theme":"base","themeVariables":{"actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","actorLineColor":"#8b949e","signalColor":"#8b949e","signalTextColor":"#e6edf3","labelBoxBkgColor":"#2d333b","labelBoxBorderColor":"#6d5dfc","labelTextColor":"#e6edf3","loopTextColor":"#e6edf3"}}}%%
sequenceDiagram
    autonumber
    participant Blender
    participant Fit as EFIT_OT_fit
    participant Session as fit_session
    Blender->>Fit: poll(context)
    Fit-->>Blender: Available with valid inputs and no live Preview
    Blender->>Fit: execute(context) on click
    alt Input excluded or clothing blocked
        Fit-->>Blender: Report error and return CANCELLED
    else Inputs accepted
        Fit->>Session: start(context, cloth, body, p)
        Session-->>Fit: Preparation after successful setup
        Fit-->>Blender: Open controls and return FINISHED
    end
```
<!-- Sources: elastic_fit/panels.py:103-110, elastic_fit/operators.py:18-81, elastic_fit/fit_session.py:64-99 -->

A successful Fit returns `{"FINISHED"}` when Preview starts, not when the user accepts it. On failure, `execute` can return `{"CANCELLED"}`. A call through `bpy.ops` can instead raise `RuntimeError` for a failed poll or an error report. Compare `_check_invalid_exclusive_groups` with `_check_excluded_fit_input` <sup>[suite_fit_pipeline.py:357](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L357-L373) · [L110](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L110-L139)</sup>.

## Fitting operators

In the nightly build, `efit.check_pose` reports [contact and rig warnings](Constrained-Fit#read-check-pose). `efit.corrective` [adds a key to a copy](Constrained-Fit#correct-a-pose-on-a-duplicate). Both require distinct visible meshes in Object or Pose Mode outside Preview. See [`_PoseOperation`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/pose_check.py#L117-L170).

A vertex is a mesh point. A Saved fit stores original vertex positions for a particular mesh. It is not a backup of the object. `fit_session.current` limits Apply and Cancel to the scene that started Preview <sup>[saved_fit.py:115](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L115-L141) · [fit_session.py:147](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L147-L171)</sup>.

| Button and ID | When available | What the command does | Source |
|---|---|---|---|
| Fit Clothing `efit.fit` | Different Body and Clothing objects, no live Preview, valid group if exclusive | `EFIT_OT_fit` validates the inputs. `start` prepares the fit, writes the shape and starts Preview. | [operators.py:11](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L11-L81) · [fit_session.py:64](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L64-L99) |
| Apply `efit.preview_apply` | Current Preview | `EFIT_OT_preview_apply` calls `apply`. It applies temporary smoothing on a copy first, restores saved UVs (texture coordinates) where possible and keeps the Saved fit. | [operators.py:84](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L84-L106) · [fit_session.py:218](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L218-L235) · [L259](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L259-L300) |
| Cancel `efit.preview_cancel` | Current Preview | `EFIT_OT_preview_cancel` calls `cancel`. It removes Preview smoothing, writes the starting coordinates and discards the Saved fit. | [operators.py:109](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L109-L131) · [fit_session.py:192](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L192-L203) · [L315](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L315-L330) |
| Remove Fit `efit.remove` | Matching Saved fit and no Preview using this mesh | `EFIT_OT_remove` calls `remove`. It restores saved positions, discards the Saved fit and leaves modifiers untouched. | [operators.py:134](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L134-L157) · [fit_session.py:174](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L174-L195) · [L333](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L333-L341) |

`_draw_action_buttons` swaps Fit Clothing and Remove Fit for Apply and Cancel. Both finish paths call `_finish` on success. That returns the panel to the Fit tab and full fitting. If either command reports a smoothing conflict, follow [Troubleshooting](Troubleshooting) before making other changes <sup>[panels.py:91](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L91-L110) · [fit_session.py:198](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L198-L203) · [operators.py:93](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L93-L104) · [L118](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L118-L129)</sup>.

### What if I fit the jacket twice?

A successful new Preview replaces the previous Saved fit. `stage_preview` stores the coordinates at this start, not a history of previous shapes. To start again from the original jacket, use Remove Fit before another Fit Clothing <sup>[saved_fit.py:115](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L115-L141) · [pipeline.py:50](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L50-L57)</sup>.

```mermaid
flowchart TD
    A[Original jacket] -->|Fit then Apply| B[Fitted jacket with original positions saved]
    B -->|Remove Fit| A
    B -->|Fit again| C[Second Preview with fitted positions saved]
    C -->|Cancel| D[First fitted shape without a Saved fit]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/fit_session.py:64-99, elastic_fit/fit_session.py:276-341, tests/blender_suites/suite_fit_pipeline.py:1200-1228 -->

Question: After Apply → Fit Clothing → Cancel, can Remove Fit still recover the original jacket?

Answer: No. `_check_refit_after_apply` compares actual coordinates and vertex markers. The second Cancel restores the first fitted shape and removes the second set of markers. The first set is already gone <sup>[suite_fit_pipeline.py:1200](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L1200-L1228)</sup>.

### Why is the button gray, or why did it stop?

In Blender's Python Console, inspect availability without starting a fit. This example adapts `_assert_fit_setup_controls` and the Preview tests <sup>[suite_fit_pipeline.py:142](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L142-L154) · [check_application.py:84](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_application.py#L84-L101)</sup>.

```python
import bpy
p = bpy.context.scene.efit_props
print(p.ui_tab, p.fit_mode, [row.group_name for row in p.exclusive_groups])
print(bpy.ops.efit.fit.poll(), bpy.ops.efit.preview_cancel.poll())
```

With two different valid meshes, no live Preview and Exclusive mode, try an empty list. Expect `False False`. Choose a real cuff group and expect `True False`. Start Fit successfully in the panel and expect `False True` in that scene <sup>[operators.py:18](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L18-L28) · [L114](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L114-L121)</sup>.

```mermaid
flowchart TD
    A{Button drawn?} -->|No| B[Inspect tab and current Preview]
    A -->|Yes| C{Parent layout enabled?}
    C -->|No| D[Inspect row or column conditions]
    C -->|Yes| E{Operator poll passes?}
    E -->|No| F[Inspect scene inputs and live Preview]
    E -->|Yes| G[Read execute report and called function]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/panels.py:91-110, elastic_fit/panels.py:295-314, elastic_fit/panels.py:455-493, elastic_fit/operators.py:18-81 -->

| Symptom | Explanation and next step | Source |
|---|---|---|
| Fit is gray but Apply and Cancel are absent | `has_live_preview` searches across scenes. `current` needs the original scene, mesh identity and vertex count. Return to the starting scene. | [fit_session.py:147](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L147-L171) · [operators.py:18](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L18-L28) |
| Fit runs but stops | Both meshes must belong to the active View Layer, the objects available in this view. Include any excluded collection. Review [blockers](Panel-UI#blockers-detected) before removing anything. | [operators.py:35](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L35-L58) |
| Apply or Cancel stops | Keep vertex order, connections and the original Preview smoothing modifiers intact. Apply also needs the jacket in this View Layer and matching UV data. | [saved_fit.py:93](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L93-L103) · [fit_session.py:276](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L276-L293) · [L315](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L315-L330) |
| Remove Fit is gray | Select the fitted jacket in Clothing. Finish any Preview using its mesh. `can_restore` compares the mesh data name, saved key and coordinate count. Renaming only the object is safe. | [fit_session.py:174](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L174-L189) · [saved_fit.py:148](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L148-L164) |
| Remove Fit runs but stops | Switch to Object Mode. `restore_coordinates` rejects older fits without vertex identities, changed connections and reordered vertices before writing. | [saved_fit.py:177](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L177-L189) |

Give the jacket its own mesh data before Fit. A linked copy shares the same vertices, so fitting one changes both. `start` refuses a conflicting Saved fit on another user of the mesh. `_bake_smoothing` rejects multiple real users. If Apply reports a shared mesh, cancel Preview before making the jacket independent <sup>[fit_session.py:64](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L64-L74) · [saved_fit.py:167](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L167-L174) · [fit_session.py:218](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L218-L221)</sup>.

### Try a change: correct the directions for a missing group

`EFIT_OT_fit.poll` and `execute` both point to Advanced Settings. `_full_tab` actually draws Groups to Fit immediately under Exclusive Vertex Group Mode. This is a message problem, not a membership problem <sup>[operators.py:21](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L21-L27) · [L60](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L60-L66) · [panels.py:417](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L417-L430)</sup>.

In a practice checkout, give both failure paths the same direction. For example, define this text above `EFIT_OT_fit` and pass it to `cls.poll_message_set` and `self.report({"ERROR"}, ...)`. Leave both guards and their return values intact.

```python
_MISSING_GROUP = "In Groups to Fit below Exclusive Vertex Group Mode, choose an existing clothing group."
```

Use the console example above with an empty list and then a nonexistent name. In each case, expect a failed poll. In the panel, make sure that the disabled button points to the visible list. Choose a valid group to make the button available again. Do not call `execute` directly to bypass a failed poll.

For a regression test, read `_check_invalid_exclusive_groups`. It looks for “Groups to Fit”, unchanged positions and no Preview. It does not detect the wrong location. In that test, require the reported direction to exclude “Advanced Settings” too. Keep the geometry and Preview assertions. Run the generated Fit Pipeline suite as described in [Testing](Testing) <sup>[suite_fit_pipeline.py:357](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L357-L386)</sup>.

## Utility operators

These buttons change different things. Clear Blockers deletes data from the clothing. Reset Defaults changes scene properties. Neither is a substitute for Remove Fit <sup>[operators.py:160](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L160-L257)</sup>.

### Clear Blockers

Save a separate copy before pressing Clear Blockers (`efit.clear_blockers`). A shape key stores an alternate shape. A modifier is an effect on an object. The command deletes all clothing shape keys and blocking modifiers without applying the effects. The warning names only the first three blocking modifiers. Inspect the complete list first <sup>[panels.py:71](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L71-L89) · [operators.py:173](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L173-L203)</sup>.

`EFIT_OT_clear_blockers.poll` requires a clothing mesh. The panel separately decides whether to show the button. `execute` switches to Object Mode if needed and selects the clothing to remove shape keys. `fit_blockers` exempts armatures and recognized previous smoothing <sup>[operators.py:160](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L160-L203) · [fit_session.py:57](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L57-L61)</sup>.

An `EFit_` prefix alone does not qualify. `is_previous_smoothing` matches both name and type. For example, `EFit_Smooth` matches Corrective Smooth, not Bevel. Replace Previous removes recognized smoothing when a new Preview starts successfully. Turn it off and existing smoothing stops startup. Cancel does not recover smoothing that startup removed <sup>[preview_smoothing.py:36](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L36-L52) · [fit_session.py:89](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L89-L98) · [suite_fit_pipeline.py:911](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L911-L934)</sup>.

### Reset Defaults

`EFIT_OT_reset_defaults` (`efit.reset_defaults`) requires no live Preview. It calls `property_unset` on a list of names, not on every scene property. It resets fitting values, mode, tab and several sections. It keeps mesh choices, group lists and jacket positions. See [Properties](Properties#reset--cleanup) for the boundaries <sup>[operators.py:206](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L206-L257) · [check_application.py:38](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_application.py#L38-L57)</sup>.

## Vertex group list operators

Add Group creates a scene row. Choose an existing clothing group in that row. The minus button receives a zero-based `index`. It removes the row, not the named vertex group or its points <sup>[panels.py:301](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L301-L314) · [check_application.py:16](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_application.py#L16-L35)</sup>.

| List | Add and remove IDs | Live fields | Source |
|---|---|---|---|
| Groups to Fit | `efit.exclusive_group_add`, `efit.exclusive_group_remove` | Influence for the exclusive fit | [operators.py:331](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L331-L366) · [panels.py:295](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L295-L314) |
| Offset Fine Tuning | `efit.offset_group_add`, `efit.offset_group_remove` | Influence for a full fit | [operators.py:260](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L260-L293) · [panels.py:225](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L225-L244) |
| Proximity Falloff → Tune Per Group | `efit.proximity_group_add`, `efit.proximity_group_remove` | Distance mode, start, end and curve | [operators.py:296](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L296-L328) · [panels.py:146](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L146-L189) |

Influence starts at 100%. For it to affect the gap, start Fit with a positive Offset. Exclusive mode uses Groups to Fit instead of Offset Fine Tuning <sup>[properties.py:129](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L129-L168) · [deformation.py:282](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L282-L293)</sup>.

During Preview, the panel locks names and list buttons. All three add operators and exclusive removal also reject a live Preview in `poll`. Offset and proximity removal have no such guard. `EFIT_OT_proximity_group_remove.execute` illustrates why a gray button alone does not protect a Python caller <sup>[operators.py:278](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L278-L293) · [L313](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L313-L328)</sup>.

```python
groups = context.scene.efit_props.proximity_groups
if 0 <= self.index < len(groups):
    groups.remove(self.index)
    _efit_preview_update(context)
return {"FINISHED"}
```

Question: What happens if a script removes index `-1` from three rows?

Answer: It returns `{"FINISHED"}` without changing anything. Unlike Python list indexing, `-1` does not select the last row here. A valid removal requests a Preview update. The proximity suite compares the formerly affected points with the remaining group after a scripted removal <sup>[suite_proximity.py:367](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_proximity.py#L367-L389)</sup>.

### Test the effects, not just the return value

From the repository root, run the controls group with `blender` on your PATH or `BLENDER_PATH` set. `run_native` uses a disposable Blender profile and the checkout. No jacket file is required <sup>[check_project_contracts.py:24](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L24-L29) · [L66](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L66-L92) · [L150](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L150-L156) · [L304](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L304-L317)</sup>.

```sh
python tools/check_project_contracts.py --check controls
```

Look for `Passed controls` and `Result: 1/1 selected groups passed.` Other groups print `NOT RUN`. `check_rows` exercises five indices on each list, then compares the surviving names and the mesh weights. `check_reset`, `check_blockers` and `check_history` cover reset, deletions and availability after undo or redo. A failure in `check_rows` with intact mesh weights points first to the scene list, not the geometry code <sup>[check_application.py:16](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_application.py#L16-L57) · [L60](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_application.py#L60-L115) · [check_project_contracts.py:282](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L282-L300)</sup>.

## Tools and updates

The nightly also registers [avatar operators](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_tools.py#L100-L126). See [Avatar Tools](Avatar-Tools) for import presets, the fit slider, bone edits and export.

Finish Preview before switching tabs. [Tools](Tools) uses its own selection rules. [Updater](Updater) separates discovery, transfer and installation. Do not use Restart and Install to test button availability. Save an untitled file yourself before restarting <sup>[panels.py:389](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L389-L400) · [L482](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L482-L493)</sup>.

| Command | ID and input | Source |
|---|---|---|
| Apply Display Settings | `efit.armature_display` uses the active armature. | [armature_ops.py:34](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L34-L50) |
| Merge Armatures | `efit.merge_armatures` requires distinct Base and To Merge armatures in Object Mode. Merge Bones removes the donor. | [armature_ops.py:53](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L53-L70) · [L143](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L143-L163) |
| Split Mesh | `efit.mesh_split` uses the active mesh. A blank group blocks a group split. A nonexistent name fails during execution. | [mesh_ops.py:27](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L27-L91) |
| Join Meshes | `efit.mesh_join` needs an active mesh and at least two selected meshes. | [mesh_ops.py:94](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L94-L135) |
| Check for Updates | `efit.check_update` requires no live Preview. | [operators.py:369](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L369-L383) |
| Download | `efit.download_update` asks `updater.can_download()` before requesting a transfer. | [operators.py:386](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L386-L400) |
| Restart and Install | `efit.install_restart` asks `updater.can_install()`. It requests a save only for a named, changed file with saving enabled. | [operators.py:403](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L403-L421) |

## Related pages

[Panel UI](Panel-UI) explains hidden controls. [Properties](Properties) covers value changes. [Fitting Pipeline](Fitting-Pipeline) and [Live Preview](Live-Preview) trace the work after `execute`. For a failed command, start with [Troubleshooting](Troubleshooting).
