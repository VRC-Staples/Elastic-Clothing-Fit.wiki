# Debug a failed fit

> The code examples linked to [`8703a75`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/tree/8703a75f6d1c2428a0319d0dfc844d065dfcd23d) describe that Classic snapshot. See [the nightly guide](Home#curious-about-the-code) for current code paths.

Treat “nothing happened” as a starting point. Did Blender refuse the command, did the callback skip the write, or did the math return the same coordinates? Each case leaves different evidence.

> **Protect the scene first.** Save a separate copy before deleting anything. Loading a file, Undo and Redo end the live Preview. If you need to inspect that session, record the state before trying recovery. <sup>[__init__.py:95](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L95-L103) · [L189](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L189-L194)</sup>

If a slider changes but Apply refuses, [look for a rejected repair](Constrained-Fit#when-the-last-good-shape-stays-on-screen). If only a bent joint clips, [inspect its weights](Constrained-Fit#read-check-pose). For a flattened bow, [use a separate detail group](Avatar-Tools#keep-a-bow-from-flattening). If the panel differs from the checkout, [compare the installed build](First-Fit#install-and-find-the-panel).

## Collect a useful reproduction

Record the add-on revision or ZIP, Blender version, mode, scene, body and clothing selection. Note whether two objects share mesh data. Write the shortest action sequence and state one expected result and one observed result. Use a generated mesh instead of sharing a private avatar.

For example: “Fit → rename the Preview Laplacian modifier → create a different Laplacian under its old name → Cancel. Expect refusal with no changes to coordinates or modifiers.” This is an **expected safety stop**. Deleting the replacement would be a bug. `_check_smoothing_conflict` exercises exactly this case. <sup>[suite_fit_pipeline.py:875](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L875-L908)</sup>

### Where to stop in a debugger

| Observation | Inspect first | Source |
|---|---|---|
| Control missing or disabled | Which branch did `SVRC_PT_elastic_fit.draw` take? Is the row enabled? | [panels.py:455](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L455-L487) |
| Command refused before any work | Did `EFIT_OT_fit.poll` return false? | [operators.py:17](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L17-L27) |
| Error after clicking Fit Clothing | Read `execute` and the exception from `fit_session.start`. | [operators.py:29](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L29-L75) |
| Slider changes but no motion | Does `_efit_preview_update` reach `prepared.evaluate`? Does the returned row differ? | [preview.py:16](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L16-L46) |
| Apply or Cancel stops | Did layout or modifier validation fail before the write? | [fit_session.py:276](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L276-L300) · [L315](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L315-L330) |
| Only Remove Fit fails | Compare `can_restore` with the stricter `restore_coordinates`. | [saved_fit.py:148](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L148-L190) |

## Fit Clothing is unavailable

First separate **visibility**, **availability** and **execution**. The [panel](Panel-UI) chooses what to draw. The [operator](Operators#fitting-operators) decides whether Blender can run the command. Its `execute` method checks the input again before it changes data.

In Blender’s Python Console, with the add-on enabled, these expressions read the current state. They do not start a fit. <sup>[__init__.py:185](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L185-L194) · [operators.py:12](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L12-L59)</sup>

```python
import bpy
p = bpy.context.scene.efit_props
print(p.body_obj, p.clothing_obj, p.fit_mode)
print(bpy.ops.efit.fit.poll())
```

- **False:** check for missing or identical objects, another live Preview or an empty selection of valid exclusive groups. The group name must resolve on the clothing.
- **True, then an error:** check that the two objects are meshes in the active View Layer. Inspect blockers. `poll()` does not prove that `execute()` will succeed.
- **No `efit_props`:** check registration in the Blender instance running the console. Ordinary project Python is not the Blender console. [Trace registration](Architecture#registration-order).

## The jacket shares its mesh

Two objects can point at one mesh. In the console above, after selecting a clothing mesh, inspect `p.clothing_obj.data.name` and `p.clothing_obj.data.users`. Do not confuse the object name with the mesh data-block name. <sup>[saved_fit.py:148](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L148-L174)</sup>

`start` refuses a shared mesh when it finds another object with a matching Saved fit. A different failure happens later: `_bake_smoothing` refuses more than one real user, excluding the fake-user flag. A successful start does not guarantee that Apply can bake modifiers. <sup>[fit_session.py:64](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L64-L74) · [L218](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L218-L236)</sup>

If safe, cancel the current attempt before giving the garment its own mesh data. Replacing the mesh mid-Preview invalidates the original binding. `_bound_clothing` checks mesh identity and vertex count. <sup>[fit_session.py:142](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L142-L155)</sup>

## Fit blockers

Start at `fit_blockers`. Shape keys can store alternate garment shapes. **Clear Blockers deletes all shape keys and blocking modifiers**, not just the item you noticed. Cancel cannot recover those deletions. <sup>[fit_session.py:57](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L57-L61) · [operators.py:160](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L160-L202)</sup>

| Clothing stack | Expected behavior in development builds | Source |
|---|---|---|
| Armature modifier called `EFit_Rig` | Not a blocker. Clear Blockers leaves it alone. | [fit_session.py:57](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L57-L61) |
| `EFit_Smooth` with type `CORRECTIVE_SMOOTH`, or `EFit_Laplacian` with type `LAPLACIANSMOOTH` | Recognized as previous smoothing. **Replace Previous** permits replacement. With it off, Fit stops. | [preview_smoothing.py:10](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L10-L12) · [L36](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L36-L52) |
| Generated Preview name with the correct type and identifier | Same rule. `EFit_Preview_Smooth_custom` does not qualify. | [preview_smoothing.py:36](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L36-L45) · [L73](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L73-L81) |
| Bevel called `EFit_Smooth` | Still a blocker. A prefix is not enough. | [suite_fit_pipeline.py:911](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L911-L936) |

Replace Previous defaults to on. Turn it off under **Advanced Settings → Reset & Cleanup** before fitting if you need to inspect an old effect. Do not rename an unrelated modifier to bypass the check. <sup>[properties.py:438](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L438-L442) · [panels.py:246](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L246-L248)</sup>

## Preview smoothing changed

There are two different tests for a modifier. `is_previous_smoothing` recognizes a candidate at startup by name and type. During Preview, `_OwnedModifier.matches` also checks its address and persistent ID when available. `PreviewSmoothing.resolve` refuses a mismatch. Reusing the startup check here could delete somebody else’s modifier. <sup>[preview_smoothing.py:19](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L19-L71)</sup>

**Recovery:** Apply or Cancel shows the expected name. If the original effect still exists, free its old name and restore it to the original. Retry Cancel. If the original is gone, undo back to before Fit or use a backup. Do not create a lookalike or use Clear Blockers. <sup>[panels.py:462](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L462-L479) · [suite_fit_pipeline.py:891](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L891-L906)</sup>

## The slider moves but the jacket does not

Trace one Fit Amount update in this order. Use the [array example](First-Fit#read-the-test-before-the-implementation) if you need a known input.

1. **Callback.** If `_efit_preview_update` never runs, check the property’s `update` and the registered string key. A missing handler is a silent return. <sup>[properties.py:21](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L21-L22) · [state.py:115](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L115-L130)</sup>
2. **Session.** If `current(context)` returns `None`, check the original scene, clothing binding, mesh identity and vertex count. A session can exist elsewhere while the current scene has none. <sup>[fit_session.py:147](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L147-L171)</sup>
3. **Guard.** If execution stops before evaluation, check Object Mode, vertex order, edges and owned modifiers. Inspect `state._efit_last_error` with the current trace. Identical conflicts do not print repeatedly. <sup>[preview.py:9](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L9-L44) · [L57](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L57-L67)</sup>
4. **Math.** If a particular point stays still, check its [vertex category](Fitting-Pipeline#which-vertices-move). Inspect the matching fitted row, not the mesh index. A proximity weight of zero removes its direct fit movement. <sup>[deformation.py:1](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L1-L8) · [L271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L271-L295)</sup>
5. **Write.** If `coordinates` changed, check the target of `foreach_set` and any active [smoothing](Live-Preview#live-smooth-modifiers). A correct base mesh and a different displayed shape can coexist. <sup>[preview.py:41](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L41-L56) · [preview_smoothing.py:83](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L83-L126)</sup>

**One known cache trap:** group membership can change without changing the group index or tuning values. `_get_proximity_weights` can reuse the old result because those settings form the cache key. End the attempt safely and fit again. `test_first_preview_reads_current_membership_after_initial_fit` covers the first Preview update, not every later membership edit. <sup>[state.py:90](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L90-L112) · [test_deformation.py:285](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L285-L293) · [PATCH_NOTES.md:15](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/PATCH_NOTES.md#L15)</sup>

## Remove Fit is unavailable or refuses to run

`can_remove` rules out a mesh bound to Preview, even through a linked duplicate. `can_restore` checks the mesh key, data-block name and coordinate count. `restore_coordinates` also checks the identity format, Object Mode, topology and point order. This explains how a visible button can still refuse a write. <sup>[fit_session.py:174](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L174-L190) · [saved_fit.py:148](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L148-L190)</sup>

**Predict the outcome:** swap two vertex rows without changing the count. Should Remove Fit restore the old coordinates?

<details>
<summary>Why the count is not enough</summary>

No. A coordinate belongs to a particular vertex. Restoring by row after a reorder could move the cuff to the collar. Restore the original mesh and order or use your backup. Do not bypass the guard for an older Saved fit without vertex identities. See `check_row_case` and `_check_legacy_remove_refusal`. <sup>[check_fit_contracts.py:191](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_fit_contracts.py#L191-L217) · [suite_fit_pipeline.py:1106](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L1106-L1126)</sup>

</details>

Moving points by hand is different. The layout can still match, so Remove Fit can overwrite those edits. Save a copy first. Remove Fit restores recorded positions and leaves modifiers intact. <sup>[fit_session.py:192](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L192-L197) · [L333](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L333-L341) · [PATCH_NOTES.md:10](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/PATCH_NOTES.md#L10-L15)</sup>

## Related pages

[Pick a test for your reproduction](Testing#choose-the-smallest-check) · [Apply, Cancel and Remove Fit](Live-Preview#when-preview-mode-ends) · [Update problems](Updater#when-the-update-stops)
