# Properties: what happens when a value changes?

> The code examples linked to [`8703a75`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/tree/8703a75f6d1c2428a0319d0dfc844d065dfcd23d) describe that Classic snapshot. See [the nightly guide](Home#curious-about-the-code) for current code paths.

You turn on Tune Per Group during Preview. The panel switches from one set of distance controls to several rows, but the jacket does not move. Why does changing a distance in one row move it immediately?

Blender calls its system of named, typed properties RNA. `EFitProperties` describes the fields. `register` attaches a group of those fields to each scene as `efit_props`. The [panel](Panel-UI) reads their current values. An `update` callback is a function Blender calls when a value changes <sup>[__init__.py:187](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L187-L205) · [properties.py:170](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L170-L180) · [panels.py:455](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L455-L459)</sup>.

### Read the definition and the current value

Use Blender's Python Console with the add-on enabled. This read-only example adapts the default and tab inspections in `suite_ux_tabs.py` <sup>[suite_ux_tabs.py:68](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_ux_tabs.py#L68-L83)</sup>.

```python
import bpy
p = bpy.context.scene.efit_props
field = type(p).bl_rna.properties["use_proximity_group_tuning"]
print(field.name, field.default, p.use_proximity_group_tuning)
```

`field.name` is the label, `field.default` is the starting value and `p.use_proximity_group_tuning` is the current choice. In a new scene, expect `Tune Per Group False False`. Turn it on and repeat the last line. Only the final value changes <sup>[properties.py:544](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L544-L548)</sup>.

Compare these declarations in `EFitProperties` <sup>[properties.py:493](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L493-L498) · [L544](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L544-L548)</sup>.

```python
use_proximity_falloff: BoolProperty(
    name="Proximity Falloff",
    description="Reduce fit strength for parts farther from the body, keeping volume in loose areas like puffy sleeves or skirts",
    default=False,
    update=_on_preview_prop_update,
)
```

```python
use_proximity_group_tuning: BoolProperty(
    name="Tune Per Group",
    description="Set different proximity falloff settings for individual vertex groups",
    default=False,
)
```

Only the first declaration requests a recalculation. `_draw_proximity_falloff` reads both switches when Blender redraws the panel. `_get_proximity_weights` reads them when the next calculation runs. A redraw and a recalculation are separate events <sup>[panels.py:146](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L146-L189) · [state.py:87](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L87-L111) · [preview.py:32](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L32-L45)</sup>.

```mermaid
flowchart LR
    A[Change Tune Per Group] --> B[Scene stores choice]
    B --> C[Panel shows global or group fields]
    D[Change a live distance] --> E[Preview callback]
    E --> F[Read current choice and distances]
    B --> F
    F --> G[Write new vertex positions]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/properties.py:93-114, elastic_fit/properties.py:544-548, elastic_fit/panels.py:146-189, elastic_fit/preview.py:32-45, elastic_fit/state.py:87-111 -->

[Try a callback change](Properties#try-a-change-make-tune-per-group-live) below. For the reference tables, Live means the value can affect this Preview. New Fit means choose it before Fit Clothing. To start again from the same shape, click Cancel first. Apply keeps the changed shape as the starting point for another Fit <sup>[fit_session.py:64](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L64-L98) · [L276](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L276-L300) · [L315](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L315-L330)</sup>.

## Fit Settings: loosen the jacket or change the gap

On `dev`, choose `fit_solver`, `seam_group`, `rigid_group` and `clearance_group` before Fit. The [gap controls](Constrained-Fit#choose-a-control) `minimum_clearance`, `region_clearance` and `repair_strain` have live callbacks. Each [Classic detail](Avatar-Tools#keep-a-bow-from-flattening) has a live `detail_gap`. See [`EFitProperties`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/properties.py#L308-L341) and [`EFitDetailGroup`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/properties.py#L154-L162).

| Label and RNA name | Default and limits | When and why | Source |
|---|---|---|---|
| Fit Amount `fit_amount` | 0.67, 0 to 1 | Live. Lower values keep more of the original shape. At 1, use all calculated movement before distance reduction. | [properties.py:334](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L334-L342) · [deformation.py:271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L271-L278) |
| Offset `offset` | 0.005, 0 to 0.5 | Live. Sets a target gap, not an exact separation everywhere. | [properties.py:344](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L344-L354) · [pipeline.py:182](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L182-L193) · [deformation.py:258](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L258-L268) |
| Proxy Resolution `proxy_triangles` | 300,000, 10,000 to 2,000,000 | New Fit. Targets a triangle count for the temporary jacket copy, the proxy. More detail can take longer. | [properties.py:356](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L356-L363) · [pipeline.py:85](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L85-L110) · [state.py:21](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L21-L33) |
| Preserve UVs `preserve_uvs` | On | New Fit. Saves UVs (texture coordinates). Apply restores matching map names but does not recreate deleted maps. | [properties.py:365](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L365-L369) · [fit_session.py:83](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L83-L91) · [L259](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L259-L271) · [state.py:36](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L36-L59) |
| Hull Fit `use_proxy_hull` | Off | New Fit. Wraps the proxy around a simplified body shell. Try this if fabric pulls into a narrow gap. | [properties.py:371](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L371-L380) · [pipeline.py:63](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L63-L74) |

`_draw_fit_settings` locks the last three rows during Preview. Fit Amount at zero stops the main movement, not group offsets or separate smoothing. Use Cancel to recover the starting positions <sup>[panels.py:131](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L131-L144) · [deformation.py:271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L271-L299) · [preview_smoothing.py:83](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L83-L115)</sup>.

## Fit mode and exclusive toggle: choose which parts move

Body (`body_obj`) and Clothing (`clothing_obj`) start empty. `_mesh_poll` filters the pickers to meshes. Choose two different objects. A vertex group names points on a mesh. Only positive weights count as membership for fitting or preservation <sup>[state.py:13](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L13-L18) · [properties.py:300](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L300-L311) · [operators.py:18](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L18-L28) · [pipeline.py:135](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L135-L171)</sup>.

`_on_exclusive_mode_toggle` translates a checkbox into a choice between two methods. This is a one-way assignment. For a script that mimics the panel, set `p.use_exclusive_mode` rather than writing `p.fit_mode` alone <sup>[properties.py:17](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L17-L18) · [L313](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L313-L332) · [suite_ux_tabs.py:85](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_ux_tabs.py#L85-L119)</sup>.

```python
def _on_exclusive_mode_toggle(self, context):
    self.fit_mode = "EXCLUSIVE" if self.use_exclusive_mode else "FULL"
```

| Goal | Before Fit | During Preview | Source |
|---|---|---|---|
| Fit the whole jacket | Leave Exclusive Vertex Group Mode off and Preserve Group blank. | Change Fit Amount or Offset. | [pipeline.py:156](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L156-L171) · [panels.py:131](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L131-L144) |
| Protect the zipper from direct fitting | Choose its name in Preserve Group → Group (`preserve_group`). | Adjust preserve-follow below. | [panels.py:199](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L199-L210) · [properties.py:423](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L423-L437) |
| Fit only a cuff | Turn on Exclusive mode. Add the cuff to Groups to Fit (`exclusive_groups`). | Adjust its Influence. Other points stay frozen in the fit calculation. | [pipeline.py:139](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L139-L155) · [panels.py:295](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L295-L314) |
| Give the cuff more room in a full fit | Add it to Advanced Settings → Offset Fine Tuning (`offset_groups`). | Adjust its Influence. | [properties.py:555](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L555-L560) · [panels.py:225](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L225-L244) |

`_group_name_search` and `_preserve_group_search` ignore capitalization and return matches in reverse group order. Pick the actual name. `prepare_fit` warns and skips a missing preserve group. Exclusive mode requires at least one existing group <sup>[properties.py:52](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L52-L70) · [pipeline.py:50](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L50-L57) · [operators.py:18](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L18-L28)</sup>.

Separate smoothing modifiers can still move vertices outside the cuff. `_efit_classify_vertices` clears the preserve name in Exclusive mode. `PreviewSmoothing._create` has no exclusive list to restrict the effect. To keep other points fixed, set Elastic Iterations to 0 and turn Laplacian Smooth off <sup>[pipeline.py:139](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L139-L155) · [fit_session.py:93](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L93-L94) · [preview_smoothing.py:73](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L73-L115)</sup>.

### Preserve Group

Preserve-follow moves protected points with nearby fitted points. The panel reveals these live controls after you enter a group name. Exclusive mode hides the section and skips preserve-follow <sup>[panels.py:199](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L199-L210) · [L422](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L422-L438) · [pipeline.py:74](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L74-L76)</sup>.

| Label and RNA name | Default and limits | Effect | Source |
|---|---|---|---|
| Follow Strength `follow_strength` | 1, 0 to 1 | At 0 the zipper does not follow. At 1 it takes the full calculated movement. | [properties.py:429](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L429-L437) · [deformation.py:251](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L251-L256) |
| Follow Neighbors `follow_neighbors` | 8, 1 to 64 | Samples nearby fitted points to estimate that movement. | [properties.py:484](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L484-L492) · [deformation.py:251](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L251-L256) |

`PreparedFit.evaluate` passes the fitted positions from before the group offsets to `_apply_follow`. Giving a nearby cuff more room does not add that extra movement to the zipper <sup>[deformation.py:271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L271-L299)</sup>.

### Offset Fine Tuning

`EFitOffsetGroup` and `EFitExclusiveGroup` both define `influence`. It starts at 100% and accepts 0% to 1,000%. `PreparedFit.evaluate` chooses **one** list. Even if Offset Fine Tuning remains visible, Exclusive mode uses Groups to Fit <sup>[properties.py:129](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L129-L168) · [pipeline.py:334](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L334-L344) · [deformation.py:282](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L282-L293)</sup>.

For each matching row, the extra distance along the outward direction is `original_offset × (influence / 100 − 1) × weight`. At 100%, the row adds nothing. Lower values pull inward and higher values push outward. Overlapping rows add their contributions.

Question: Fit starts at Offset 0.005. You change it to 0.01 during Preview. How much does 150% Influence add at a cuff point with weight 1?

Answer: `0.005 × 0.5 × 1 = 0.0025`. The calculation uses the starting Offset. If Fit started at zero, cancel and start another Fit with a positive Offset. To see overlapping rows in isolation, run this [host test](Testing) from the repository root <sup>[test_deformation.py:130](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L130-L149)</sup>.

```sh
python -m pytest -q tests/test_deformation.py::test_overlapping_offsets_accumulate_and_neutral_influence_changes_nothing
```

## Shape Preservation: keep volume in the sleeves

A modifier is a Blender effect on a mesh. `PreviewSmoothing.stage` controls a temporary Corrective Smooth modifier with these live fields <sup>[preview_smoothing.py:83](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L83-L115)</sup>.

| Label and RNA name | Default and limits | Effect | Source |
|---|---|---|---|
| Elastic Strength `smooth_factor` | 0.75, 0 to 2 | Higher values favor the original silhouette. | [properties.py:382](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L382-L390) |
| Elastic Iterations `smooth_iterations` | 10, 0 to 100 | Number of correction passes. Zero disables this modifier. | [properties.py:391](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L391-L399) |

### Proximity Falloff

Turn on Proximity Falloff (`use_proximity_falloff`, off by default) to reduce fit movement far from the body. `_draw_proximity_falloff` reads this switch, not `show_proximity_falloff`. For loose sleeves, try Pre-Fit so the original gap matters <sup>[properties.py:194](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L194-L197) · [L493](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L493-L498) · [panels.py:146](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L146-L157)</sup>.

| Live field | Default and choices | Effect | Source |
|---|---|---|---|
| Mode `proximity_mode` | Post Shrinkwrap or Pre-Fit | Uses either the initial wrap or original jacket. Neither measures the latest slider result. | [properties.py:499](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L499-L508) · [pipeline.py:322](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L322-L332) · [deformation.py:198](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L198-L203) |
| Start Distance `proximity_start` | 0, 0 to 1 | At or below Start, keep full strength. | [properties.py:509](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L509-L519) · [deformation.py:118](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L118-L131) |
| End Distance `proximity_end` | 0.05, 0.001 to 1 | Set End above Start for a gradual fade to zero. Otherwise movement stops only beyond Start. | [properties.py:520](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L520-L530) · [deformation.py:118](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L118-L131) |
| Curve `proximity_curve` | Smooth | Linear fades evenly. Smooth softens both ends. Sharp fades early. Root stays stronger longer. | [properties.py:531](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L531-L543) · [deformation.py:118](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L118-L131) |

Falloff scales the main movement before group offsets. It does not scale separate smoothing modifiers <sup>[deformation.py:271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L271-L293) · [preview_smoothing.py:83](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L83-L115)</sup>.

Tune Per Group (`use_proximity_group_tuning`) starts off. Add rows to `proximity_groups` before fitting. Each `EFitProximityGroup` starts with the defaults above. The panel locks group names and list buttons during Preview <sup>[properties.py:73](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L73-L127) · [L544](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L544-L554) · [panels.py:146](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L146-L189)</sup>.

```mermaid
flowchart TD
    A{Falloff on?} -->|No| B[Full movement]
    A -->|Yes| C{Tuning on and at least one row?}
    C -->|No| D[Global distances and curve]
    C -->|Yes| E[Start every fitted point at full strength]
    E --> F[Overwrite matching points in row order]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/state.py:62-111, elastic_fit/deformation.py:271-278 -->

A blank row differs from no rows. With tuning on, a blank row selects the group calculation but matches nothing. No points fade. For overlapping groups, the last matching row wins. Compare this with the additive Influence rule above <sup>[state.py:62](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L62-L111) · [test_deformation.py:257](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L257-L266)</sup>.

## Advanced Settings: soften pinches

Open Displacement Smoothing. `PreparedFit._smooth` blends differences in movement across mesh edges. If the jacket loses detail, try fewer passes. Laplacian Smooth instead uses a separate modifier. All these fields are live <sup>[deformation.py:217](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L217-L244) · [panels.py:212](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L212-L223) · [preview_smoothing.py:87](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L87-L115)</sup>.

| Label and RNA name | Default and limits | Effect | Source |
|---|---|---|---|
| Smooth Passes `disp_smooth_passes` | 15, 0 to 50 | Zero skips the adjustment. | [properties.py:449](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L449-L456) |
| Gradient Threshold `disp_smooth_threshold` | 2, 0.5 to 10 | Lower values catch gentler pinches. | [properties.py:457](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L457-L465) |
| Min Smooth Blend `disp_smooth_min` | 0.05, 0 to 1 | Controls points with similar movement. | [properties.py:466](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L466-L474) |
| Max Smooth Blend `disp_smooth_max` | 0.80, 0 to 1 | Controls points with very different movement. | [properties.py:475](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L475-L483) |
| Laplacian Smooth `post_laplacian` | Off | Adds smoothing for small bumps. Reveals the next two fields. | [properties.py:400](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L400-L405) |
| Laplacian Factor `laplacian_factor` | 0.25, 0 to 10 | Sets the strength of that modifier. | [properties.py:406](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L406-L413) |
| Laplacian Iterations `laplacian_iterations` | 1, 1 to 50 | Sets the number of extra passes. | [properties.py:414](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L414-L422) |

## Reset & Cleanup

Replace Previous (`cleanup`) starts on. `startup_cleanup` reads it at the next Fit, even if you change it during Preview. A successful start removes previous smoothing with a recognized name and type. With replacement off, it stops instead. Other modifiers except Armature still block Fit. See [Blockers Detected](Panel-UI#blockers-detected) <sup>[properties.py:438](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L438-L443) · [fit_session.py:57](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L57-L68) · [L89](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L89-L98) · [preview_smoothing.py:36](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L36-L52)</sup>.

Reset Defaults is a command, not a switch. `EFIT_OT_reset_defaults` calls `property_unset` only on its list. Outside Preview, it restores the fitting controls, full mode and Fit tab. It closes the individual fit sections but leaves Advanced Settings itself unchanged. It keeps both meshes, the preserve name, all three lists and their values, Tools and Update. For positions, use Cancel or Remove Fit instead <sup>[panels.py:246](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L246-L249) · [operators.py:206](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L206-L257) · [check_application.py:38](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_application.py#L38-L57)</sup>.

## Tools and Update settings

| Section | Fields and starting values | Source |
|---|---|---|
| Armature Display | Display As (`armature_display_type`) starts at Stick. Other choices are Wire, Solid, B-Bone, Envelope and Octahedral. In Front (`armature_show_in_front`) starts off. | [properties.py:228](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L228-L246) |
| Merge Armatures | If both fields are empty on opening, `_on_show_merge_armatures` suggests the first two armatures by name when available. Review Base (`merge_source_armature`) and To Merge (`merge_target_armature`). Merge Bones starts on. Align Before Merge starts off. | [properties.py:37](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L37-L49) · [L247](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L247-L269) |
| Mesh Split | Split By (`mesh_split_mode`) starts at Loose Parts. Other choices are By Material and By Vertex Group. Only the last shows Group (`mesh_split_group`, empty). | [properties.py:270](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L270-L284) · [panels.py:271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L271-L277) |
| Mesh Join | Merge by Distance (`mesh_join_merge`) starts off. Turn it on to see Merge Distance (`mesh_join_threshold`), initially 0.001, range 0 to 0.1. | [properties.py:285](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L285-L299) · [panels.py:279](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L279-L285) |
| Update | Save current file before restarting (`update_save_file`) and Reopen file after update (`update_reopen_file`) start on. Both need a named file. Save appears only for unsaved changes. | [properties.py:561](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L561-L569) · [panels.py:389](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L389-L400) · [operators.py:415](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L415-L421) |

Developer Mode belongs to `EFitAddonPreferences`, not the scene. Find it in Edit → Preferences → Add-ons → .Staples. Elastic Clothing Fit. It starts off. `_on_developer_mode_update` updates the panel's cached choice <sup>[__init__.py:24](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L24-L32) · [properties.py:583](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L583-L605)</sup>.

Turn it on to reveal Nightly Dev Build (Possibly Unstable) in Update. Nightly starts off but stays visible if selected. After changing channels, request another update check. Update Server URL defaults to `http://localhost:8198`. The field also requires the `_dev_mode` marker <sup>[properties.py:570](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L570-L581) · [panels.py:344](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L344-L353) · [updater.py:263](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L263-L268) · [L341](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L341-L358)</sup>.

## How live controls work

`properties.py` forwards a change by name. `register` connects that name to a function in `preview.py`. `state.call_handler` does nothing if no handler exists. If the value changes but the jacket does not, follow the name across these files <sup>[properties.py:21](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L21-L34) · [__init__.py:195](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L195-L205) · [state.py:114](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L114-L129)</sup>.

```mermaid
%%{init: {"theme":"base","themeVariables":{"actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","actorLineColor":"#8b949e","signalColor":"#8b949e","signalTextColor":"#e6edf3"}}}%%
sequenceDiagram
    autonumber
    participant RNA as Row property
    participant State as Handler registry
    participant Preview
    participant Fit as Prepared fit
    RNA->>State: call_handler with preview_prop_update
    State->>Preview: _on_preview_prop_update
    Preview->>Preview: Find this scene's Preview and validate mesh
    Preview->>Fit: evaluate with current falloff weights
    Fit-->>Preview: Coordinates from the starting shape
    Preview->>Preview: Write coordinates and request redraw
```
<!-- Sources: elastic_fit/properties.py:21-22, elastic_fit/properties.py:93-114, elastic_fit/state.py:125-129, elastic_fit/preview.py:16-56, elastic_fit/preview.py:70-71, elastic_fit/deformation.py:258-299 -->

| Handler in `preview.py` | What to inspect | Source |
|---|---|---|
| `_on_preview_prop_update` | `_efit_preview_update` needs a current Preview and clothing outside Edit Mode. It reuses the prepared fit rather than rebuilding the proxy. | [preview.py:16](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L16-L45) · [L70](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L70-L71) |
| `_on_offset_group_influence_update` | Both Influence lists request the same position update. | [properties.py:129](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L129-L168) · [preview.py:90](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L90-L91) |
| `_on_smooth_mod_update` | `PreviewSmoothing.sync` changes temporary modifiers instead of rewriting base coordinates. | [preview.py:74](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L74-L87) · [preview_smoothing.py:117](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L117-L126) |
| `_on_offset_group_name_update` | A scripted change to an Offset Fine Tuning name rebuilds membership and weights. The panel locks that name during Preview. | [preview.py:94](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L94-L117) · [panels.py:231](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L231-L244) |

`ui_tab` starts at `FULL` (Fit). The `show_*` sections start closed. A successful Fit opens Fit Settings and Advanced Settings. `_finish` returns to Fit and full mode without clearing lists <sup>[properties.py:170](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L170-L226) · [L444](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L444-L447) · [operators.py:68](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L68-L76) · [fit_session.py:198](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L198-L203)</sup>.

### Try a change: make Tune Per Group live

This exercise changes the current behavior. Use `check_falloff_modes` in a practice checkout. Its generated jacket has two groups. At “both groups begin in Pre-Fit Mode”, both use the original gap and stay still. The global mode still uses Post Shrinkwrap, which already moved the whole jacket into `post` earlier in the test <sup>[suite_proximity.py:392](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_proximity.py#L392-L441) · [_programmatic_geometry.py:42](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/_programmatic_geometry.py#L42-L64)</sup>.

Insert these assertions just after that comparison, before the first group's mode changes. Keep the surrounding indentation. `coordinates()` copies the actual mesh positions. Do not touch a second slider between the assignment and the assertion.

```python
p.use_proximity_group_tuning = False
_assert_true(
    all((a - b).length < 1e-6 for a, b in zip(post, coordinates())),
    "turning off group tuning immediately restores global falloff",
)
p.use_proximity_group_tuning = True
_assert_equal(coordinates(), original, "turning group tuning back on restores both groups")
```

From the repository root, run the source suite with `blender` on your PATH. Expect the first comparison to fail without a callback. The offline entry registers the checkout and uses generated objects <sup>[_offline_entry.py:15](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/_offline_entry.py#L15-L45) · [check_project_contracts.py:66](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L66-L92)</sup>.

```sh
blender --background --factory-startup --disable-autoexec --offline-mode --threads 2 --python-exit-code 1 --python tests/blender_suites/_offline_entry.py -- . suite_proximity.py
```

In `EFitProperties.use_proximity_group_tuning`, add `update=_on_preview_prop_update,` after `default=False,`. Run the same command again. Expect both comparisons to pass. If only the panel changes, inspect the callback name first. If both modes give the same positions, inspect the test distances and row names before changing the math <sup>[properties.py:493](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L493-L498) · [L544](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L544-L548) · [state.py:87](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L87-L111)</sup>.

## Related pages

[Panel UI](Panel-UI) covers visibility. [Operators](Operators) covers command results. [Architecture](Architecture) traces Fit Amount. [Live Preview](Live-Preview) and [Fitting Pipeline](Fitting-Pipeline) explain the prepared fit. See [Tools](Tools) and [Updater](Updater) for non-fitting commands.
