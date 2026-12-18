# Debug a Preview without losing the starting shape

Save a separate copy before experimenting. Preview writes to the real clothing mesh. A slider change can overwrite a hand edit. Cancel restores the starting positions, but it does not undo every change to the object <sup>[preview.py:33](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L33-L45) · [fit_session.py:315](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L315-L330)</sup>.

Suppose a shoulder point starts at `x = 10` and its proposed movement is `−8`. Ignore other adjustments. At Fit Amount `0.25`, the point lands at `8`. At `0.75`, it lands at `4`, not `2`. `PreparedFit.evaluate` starts each calculation with a copy of the originals. The previous answer is not an input <sup>[deformation.py:258](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L258-L278)</sup>.

## What triggers a preview update?

The modifier trace below follows [Classic at `8703a75`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/tree/8703a75f6d1c2428a0319d0dfc844d065dfcd23d). On `dev`, only full Classic fits without rigid details use live smoothing modifiers. Exclusive fits, [rigid details](Avatar-Tools#keep-a-bow-from-flattening) and [Constrained](Constrained-Fit#where-the-two-paths-diverge) smooth a temporary copy. Start with [`strategy_for`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/fit_strategy.py#L8-L51) and [`FitSession.adjust`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/fit_session.py#L80-L115).

A callback is a function Blender calls when a property changes. The add-on separates changes to the vertex coordinates from changes to Blender effects. Start with the row that matches your control <sup>[properties.py:21](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L21-L34)</sup>.

| Change | What to expect | Source |
|---|---|---|
| Fit Amount, Offset, falloff settings, Smooth Passes or follow controls | `_efit_preview_update` calculates and writes new positions. | [properties.py:335](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L335-L355) · [L426](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L426-L545) · [preview.py:16](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L16-L57) |
| Group Influence | `_on_offset_group_influence_update` requests the same calculation. It does not rebuild the proxy. | [preview.py:91](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L91-L117) · [deformation.py:282](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L282-L293) |
| Elastic Strength, Elastic Iterations or Laplacian controls | `_on_smooth_mod_update` changes Preview smoothing, not the base positions. | [properties.py:381](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L381-L421) · [preview.py:74](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L74-L88) |
| Tune Per Group | No update callback. Change Fit Amount and return it to its old value to recalculate. | `EFitProperties.use_proximity_group_tuning` [properties.py:544](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L544-L553) and `_get_proximity_weights` [state.py:90](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L90-L112) |
| Body, clothing, Proxy Resolution, Hull Fit, Preserve UVs or fit membership | End this Preview and start a new fit. These choices belong to preparation. | `_draw_mesh_pickers`, `_draw_fit_settings` and group controls [panels.py:55](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L55-L69) · [L131](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L131-L143) · [L200](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L200-L214) · [L295](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L295-L315) |

```mermaid
%%{init: {"theme":"base","themeVariables":{"actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","actorLineColor":"#8b949e","signalColor":"#8b949e","signalTextColor":"#e6edf3","background":"#161b22"}}}%%
sequenceDiagram
    autonumber
    participant P as Property callback
    participant S as fit_session
    participant F as PreparedFit
    participant M as Clothing mesh
    P->>S: current(context)
    S-->>P: Bound clothing and session
    P->>S: Check vertex order, edges and owned effects
    P->>F: Evaluate settings and proximity weights
    F-->>P: All positions in jacket order
    P->>M: foreach_set and update
```
<!-- Sources: elastic_fit/preview.py:16-57, elastic_fit/fit_session.py:137-174, elastic_fit/saved_fit.py:84-106, elastic_fit/deformation.py:258-303 -->

### Where the session starts

`fit_session.start` records the selection and mode. It switches to Object Mode, records UVs if requested and calls `prepare_fit`. UVs are texture coordinates at face corners. `start` evaluates the first fit before it exposes a live session to callbacks <sup>[fit_session.py:64](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L64-L99) · [state.py:36](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L36-L60)</sup>.

The next steps use an `ExitStack`. Each `rollback.callback(...)` registers work to undo if setup fails. This excerpt starts after the calculation and before `_publish` <sup>[fit_session.py:83](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L83-L99)</sup>.

```python
with saved_fit.stage_preview(cloth, prepared.originals, rollback, track_uvs=bool(saved_uvs)) as layout:
    rollback.callback(_write_coordinates, mesh, prepared.originals, saved_uvs)
    _write_coordinates(mesh, coordinates, saved_uvs)
    _restore_selection(context, (cloth,), cloth, "OBJECT")
    smoothing = PreviewSmoothing(preparation.preserve_name)
    owned, obsolete = smoothing.stage(cloth, settings, rollback)
```

`_publish` binds the scene and clothing to the window manager. `_Preview` keeps the [Prepared fit](Pipeline-Module#what-stays-after-preparation), smoothing, UV snapshot, mesh identity and layout. `smoothing.finish` removes obsolete effects. `rollback.pop_all()` disarms the rollback after success <sup>[fit_session.py:28](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L28-L48) · [L88](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L88-L131) · [preview_smoothing.py:118](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L118-L126)</sup>.

To investigate a failed second fit, start at `fail_publish` in the Blender suite. It raises after the new positions and smoothing exist. The test expects the previous coordinates, row markers and smoothing to survive. It also expects no live Preview <sup>[suite_fit_pipeline.py:261](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L261-L296)</sup>.

### Where a slider update can stop

`_efit_preview_update` first skips a nested call or a missing session. `current(context)` looks for the scene that started the fit. `_bound_clothing` compares mesh identity and vertex count. It does not search by the object’s display name <sup>[preview.py:16](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L16-L25) · [fit_session.py:137](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L137-L174)</sup>.

```mermaid
flowchart TD
    A[Fit Amount changed] --> B{Already updating or no matching session?}
    B -->|Yes| C[Return without a write]
    B -->|No| D{Clothing outside Edit Mode?}
    D -->|No| E[Report a conflict before the write]
    D -->|Yes| F{Point order and edges still match?}
    F -->|No| E
    F -->|Yes| G{Original Preview modifiers still present?}
    G -->|No| E
    G -->|Yes| H[Evaluate and write all coordinates]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/preview.py:16-68, elastic_fit/fit_session.py:137-174, elastic_fit/saved_fit.py:84-106, elastic_fit/preview_smoothing.py:60-71 -->

Use these breakpoints to distinguish a refused write from a correct result that looks wrong:

1. In `current`, inspect the scene, clothing and `preview.mesh_identity`. Renaming the clothing object does not transfer its Preview to a different object with the old name <sup>[suite_fit_pipeline.py:399](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L399-L411)</sup>.
2. In `PreviewLayout.require`, compare point order and edge endpoints. A rewired edge can invalidate [smoothing neighbors](Math-Reference#adaptive-displacement-smoothing) without changing the vertex count <sup>[saved_fit.py:84](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L84-L106) · [suite_fit_pipeline.py:1077](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L1077-L1105)</sup>.
3. In `_efit_preview_update`, stop just before `foreach_set`. Compare `coordinates[vi]` with `prepared.originals[vi]`. For a fitted vertex, inspect the weight at `prepared.row_of_vertex[vi]` if `weights` exists. These are [different indices](Pipeline-Module#how-the-rows-stay-aligned) <sup>[preview.py:33](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L33-L45) · [deformation.py:177](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L177-L185)</sup>.
4. If the callback reports a conflict, inspect `state._efit_last_error`. `_report_preview_conflict` prints a repeated message only when it changes. The `finally` block clears the update flag <sup>[preview.py:9](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L9-L22) · [L55](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L55-L68)</sup>.

With developer mode active, the console’s `[ECF] tick` line separates calculation from the mesh write. `prox` measures proximity weights, `smooth` measures displacement smoothing, `preserve` measures follow and `fset` covers the write and mesh update. Do not attribute the whole tick to neighbor search <sup>[preview.py:25](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L25-L53) · [deformation.py:258](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L258-L303)</sup>.

## Live smooth modifiers

A modifier is a Blender effect on an object. The base mesh stores positions. The evaluated mesh shows the result after effects. The Blender suite reads both in `_base_coordinates` and `_evaluated_coordinates` <sup>[suite_fit_pipeline.py:240](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L240-L249) · [L753](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L753-L789)</sup>.

| To isolate… | Change this control | Source |
|---|---|---|
| Displacement smoothing in Python | Set Smooth Passes to `0`. This changes the calculated movement. | `PreparedFit._smooth` [deformation.py:217](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L217-L244) |
| Corrective smoothing in Blender | Set Elastic Iterations to `0`. Its default is `10`. | `EFitProperties.smooth_iterations` [properties.py:391](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L391-L406) |
| The independent Laplacian effect | Turn off Laplacian Smooth. If both Blender effects are off, Preview creates neither. | `PreviewSmoothing.stage` [preview_smoothing.py:83](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L83-L117) |

At startup, `is_previous_smoothing` requires a recognized name and matching modifier type. For example, a corrective modifier named `EFit_Smooth` qualifies. A name that starts with `EFit_` alone does not. Replace Previous defaults to on. If you need an old effect, turn replacement off before fitting. The fit then stops on a collision. Renaming an effect can turn it into a [Fit blocker](Troubleshooting#fit-blockers) <sup>[properties.py:438](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L438-L442) · [preview_smoothing.py:36](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L36-L52) · [fit_session.py:57](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L57-L68)</sup>.

During Preview, `resolve` looks for the exact effects the session created. `_OwnedModifier.matches` compares the name, type, Blender address and persistent identifier when available. A replacement with the same name and type is not a safe substitute. A separate `EFit_Smooth` added during Preview can survive both Apply and Remove Fit <sup>[preview_smoothing.py:19](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L19-L33) · [L60](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L60-L81) · [suite_fit_pipeline.py:757](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L757-L808)</sup>.

If Preview reports a changed effect, use Apply or Cancel to see the expected name. Free that name if another modifier occupies it. Restore the original modifier’s name. If the original is gone, undo back to before Fit or reopen your backup. Do not delete other modifiers to clear the warning. See [Preview smoothing changed](Troubleshooting#preview-smoothing-changed) <sup>[panels.py:456](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L456-L483) · [suite_fit_pipeline.py:811](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L811-L850)</sup>.

## When preview mode ends

| Action | Positions and effects | What remains | Source |
|---|---|---|---|
| Apply | Keep fitted positions and bake the owned smoothing into them. Remove those effects. | A Saved fit for Remove Fit | `apply` [fit_session.py:276](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L276-L298) |
| Cancel | Remove the owned effects and restore the start of this attempt. | No Saved fit for this attempt. No recovery of effects that Replace Previous removed. | `cancel` and `_write_originals` [fit_session.py:315](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L315-L330) · [L192](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L192-L197) |
| Remove Fit | In Object Mode, restore the matching Saved fit’s coordinates. Leave all modifiers alone. | No Saved fit after success | `remove` [fit_session.py:333](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L333-L341) and `restore_coordinates` [saved_fit.py:177](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L177-L197) |
| Load, Undo or Redo | Retire the live session. The handlers do not call Cancel. | The file or history state can still contain a Saved fit or modifiers. | `_efit_session_cleanup_on_load` and `_efit_retire_preview_after_undo` [__init__.py:93](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L93-L105) · [L187](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L187-L194) · [check_application.py:84](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_application.py#L84-L103) |

```mermaid
flowchart TD
    A[Untouched jacket] -->|Fit| B[First Preview]
    B -->|Cancel| A
    B -->|Apply| C[Applied jacket with one Saved fit]
    C -->|Remove Fit on matching mesh| A
    C -->|Start a second fit successfully| D[Second Preview based on the applied jacket]
    D -->|Cancel| E[Applied jacket without the earlier Saved fit]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/saved_fit.py:117-141, elastic_fit/fit_session.py:276-341, tests/blender_suites/suite_fit_pipeline.py:1200-1234 -->

**Exercise:** Apply a loose fit. Start a tighter fit on the same jacket and cancel it. Can Remove Fit restore the untouched garment? **Answer:** No. A successful second start replaces the first Saved fit. Cancel writes the loose shape and discards the second record. Keep separate files if you need both restore points. `_check_refit_after_apply` compares the positions and markers at each step <sup>[suite_fit_pipeline.py:1200](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L1200-L1234)</sup>.

### Why Apply can fail without closing Preview

Baking means turning a modifier’s effect into vertex coordinates. `apply` requires the clothing in the active View Layer. With smoothing active, `_bake_smoothing` refuses a mesh shared by multiple real users. It applies the effects on a temporary copy because Blender removes each modifier as it bakes it. See [shared meshes](Troubleshooting#the-jacket-shares-its-mesh) <sup>[fit_session.py:218](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L218-L236) · [L276](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L276-L298)</sup>.

`_commit_preview_mesh` saves the current values for rollback. Apply removes the live effects only after the write succeeds. With Preserve UVs on at startup, Apply restores the recorded UVs to layers that still have matching names. It skips missing layers. Cancel and Remove Fit do not restore UV edits <sup>[fit_session.py:244](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L244-L298) · [state.py:50](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L50-L60) · [fit_session.py:315](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L315-L341)</sup>.

If the second bake fails, the first bake affects only the copy. `_check_smoothing_failure_and_retry` expects the original live coordinates, UVs and effects to survive. A retry must produce the evaluated shape and restore the recorded UVs <sup>[suite_fit_pipeline.py:673](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L673-L734)</sup>.

### Why a matching vertex count is not enough

`stage_preview` marks the original point order. If it records UVs, it also marks face corners. `PreviewLayout.require` compares the point order and, for a live coordinate change, the edge endpoints. Finishing in Object Mode compares the full mesh structure. Apply also requires the recorded UV corner order. A successful Apply removes the corner markers but keeps point identities for Remove Fit <sup>[saved_fit.py:29](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L29-L76) · [L84](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L84-L106) · [L117](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L117-L141)</sup>.

`can_restore` is only a quick test for the button. It compares the saved key, mesh data name and coordinate count. `restore_coordinates` also requires vertex identities, matching structure and original order. An older Saved fit without identities cannot pass. A linked copy cannot bypass the active Preview’s mesh guard <sup>[saved_fit.py:148](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L148-L190) · [fit_session.py:174](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L174-L197)</sup>.

Save a copy before Remove Fit. Hand edits that only move points can pass all those tests. Remove Fit overwrites those positions. If you reopen a file saved during Preview, inspect any modifiers separately. A Saved fit is not a modifier or UV backup. See [Remove Fit recovery](Troubleshooting#remove-fit-is-unavailable-or-refuses-to-run) <sup>[saved_fit.py:67](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L67-L76) · [fit_session.py:333](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L333-L341)</sup>.

### Test a lifecycle change

From the repository root, run the fit checks with `blender` on your command path:

```sh
python tools/check_project_contracts.py --check fit
```

The runner starts a separate offline Blender process. The fit group expects 2,304 numerical cases, 625 operation sequences and 18 vertex-order cases. These are bounded examples, not a guarantee about every mesh <sup>[check_project_contracts.py:23](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L23-L31) · [L65](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L65-L92) · [L152](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L152-L157) · [L302](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L302-L322)</sup>.

If the sequence fails, read the prefix in `check_trace`. It tells you which actions led to the mismatch. A failed `poll` assertion means Blender offered the wrong actions. A failed coordinate assertion means an allowed action produced the wrong mesh. For a reordered loose vertex, `check_row_case` expects refusal without writes or loss of the fit state <sup>[check_fit_contracts.py:115](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_fit_contracts.py#L115-L161) · [L186](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_fit_contracts.py#L186-L224)</sup>.

## Related pages

- [Architecture](Architecture): trace a property callback from registration.
- [Pipeline Module](Pipeline-Module): inspect indices, shapes and caches.
- [Math Reference](Math-Reference): calculate a slider result before Blender effects.
- [Troubleshooting](Troubleshooting): recover from a refused update or finish.
- [Testing](Testing): choose a check for the change you plan to make.
