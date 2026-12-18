# Trace a bad fit from the jacket to the body

> The code examples linked to [`8703a75`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/tree/8703a75f6d1c2428a0319d0dfc844d065dfcd23d) describe that Classic snapshot. See [the nightly guide](Home#curious-about-the-code) for current code paths.

A jacket pulls into the gap between the legs. Its zipper moves even though you chose Preserve Group. These symptoms need different experiments. The first concerns the surface that Blender uses. The second concerns which vertices receive movement.

Use a copy of your file for [First Fit](First-Fit). Preview writes to the real clothing mesh. Cancel restores the starting positions, but it cannot restore effects that Replace Previous removed. See `start` and `cancel` <sup>[fit_session.py:64](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L64-L99) · [L315](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L315-L330)</sup>.

This chapter follows the proxy through the Classic fit. If the proxy looks right but the smoothed jacket still clips, [trace the dev solver after preparation](Constrained-Fit#where-the-two-paths-diverge).

## Why not just shrinkwrap the clothing directly?

A vertex is a point on a mesh. A face is a patch between vertices. Blender’s Shrinkwrap moves vertices toward a target surface. The add-on needs the suggested movement even for a fit that uses only half of it.

`prepare_fit` copies the jacket and its mesh. This temporary copy is the garment proxy. `_prepare_clothing_proxy` can subdivide its faces into smaller patches. The jacket keeps its own vertex numbers and faces. `_efit_shrinkwrap_proxy` records two arrays of positions on the proxy, one before the wrap and one after it <sup>[pipeline.py:31](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L31-L82) · [L85](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L85-L110) · [L182](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L182-L207)</sup>.

```mermaid
%%{init: {"theme":"base","themeVariables":{"actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","actorLineColor":"#8b949e","signalColor":"#8b949e","signalTextColor":"#e6edf3","background":"#161b22"}}}%%
sequenceDiagram
    autonumber
    participant S as fit_session.start
    participant P as prepare_fit
    participant B as Blender
    S->>P: Jacket, body and settings
    P->>B: Copy the jacket and prepare the proxy
    P->>B: Wrap the proxy around the target
    B-->>P: Proxy positions before and after
    P->>P: Transfer movement and measure body gaps
    P->>B: Remove temporary geometry
    P-->>S: FitPreparation with a PreparedFit
    S->>B: Write the first calculated jacket positions
```
<!-- Sources: elastic_fit/pipeline.py:31-76, elastic_fit/pipeline.py:319-364, elastic_fit/fit_session.py:75-99 -->

Try a flat body at height `z = 0`. One jacket corner starts at `0.02`, another at `0.08`. With Offset zero, the two suggestions are `−0.02` and `−0.08`. With no other effects, a full fit puts both at zero. Half a fit leaves them at `0.01` and `0.04`. If both corners move the same distance, inspect the transfer before you tune the sliders. The uneven panel in the Blender suite isolates this case <sup>[suite_proxy_hull.py:309](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_proxy_hull.py#L309-L332) · [deformation.py:258](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L258-L278)</sup>.

## What Hull Fit changes

A convex hull is a shell that spans inward curves. Hull Fit changes the target of Shrinkwrap. It does not replace the garment proxy or the body used to measure distance. A jacket on the shell can still be far from the body. `prepare_fit` passes `target` to the wrap and `body` to the transfer <sup>[pipeline.py:59](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L59-L76) · [L319](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L319-L332)</sup>.

The notch test puts a panel across a gap. Its left and right edges start at `x = −0.5` and `x = 0.5`. Both runs move the panel from `y = 2.25` to `y = 2` <sup>[suite_proxy_hull.py:365](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_proxy_hull.py#L365-L382)</sup>.

| Target | Where the panel lands | Final width | Source |
|---|---|---:|---|
| Body | On the two lips of the notch at `x = ±1` | 2 | Notch test [suite_proxy_hull.py:365](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_proxy_hull.py#L365-L382) |
| Hull | On the bridge across the notch at `x = ±0.5` | 1 | `_build_hull` [pipeline.py:113](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L113-L132) and the same test |

If the hem pulls into the gap, compare these two targets. If the hull hides a waist curve you need, cancel and fit again without it. Keep the other settings fixed. `EFitProperties.use_proxy_hull` describes the tradeoff <sup>[properties.py:371](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L371-L381)</sup>.

If Blender cannot make the body copy, `prepare_fit` catches `_DuplicateUnavailable`, warns and uses the body. A failure inside `_build_hull` stops the fit. The same applies if the jacket copy fails. `_temporary_fit_mesh` registers cleanup as it acquires each resource. `_assert_clean_failure` looks for leftover objects, meshes, modifiers, saved coordinates and a live Preview <sup>[pipeline.py:31](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L31-L76) · [suite_proxy_hull.py:107](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_proxy_hull.py#L107-L132) · [L265](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_proxy_hull.py#L265-L307)</sup>.

## Which vertices move?

A vertex group gives each member a weight. `_efit_classify_vertices` reads the groups on the jacket, not the selection in Edit Mode. For membership, `0.2` counts just as much as `1.0`. It does not mean a 20% fit <sup>[pipeline.py:135](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L135-L171)</sup>.

| Role | How to get it | Movement before Blender effects | Source |
|---|---|---|---|
| Fitted | Leave the fabric outside Preserve Group in full mode. In exclusive mode, include it in Groups to Fit. | Direct fit and any matching group offsets | `_efit_classify_vertices` [pipeline.py:135](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L135-L171) and `evaluate` [deformation.py:271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L271-L293) |
| Preserved | In full mode, give the zipper a positive weight in Preserve Group. | No direct fit. Nearby fitted fabric can move it through preserve-follow. | `_apply_follow` [deformation.py:251](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L251-L256) |
| Frozen | In exclusive mode, leave everything except the cuff outside Groups to Fit. | Neither direct fit nor preserve-follow | `prepare_fit` [pipeline.py:59](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L59-L76) and the exclusive test [suite_fit_pipeline.py:381](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L381-L411) |

In full mode, a blank Preserve Group fits the whole jacket. A missing name also fits the whole jacket, with a warning. In Exclusive Vertex Group Mode, the add-on ignores Preserve Group. It uses Influence in Groups to Fit for [extra offset](Math-Reference#offset-fine-tuning), not for direct fit strength <sup>[pipeline.py:50](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L50-L76) · [L135](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L135-L171) · [deformation.py:282](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L282-L293)</sup>.

Here is the exclusive branch inside `_efit_classify_vertices`. `target_vg_indices` holds the group numbers that Blender found by name <sup>[pipeline.py:139](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L139-L155)</sup>.

```python
fitted_set = set()
for v in cloth.data.vertices:
    for g in v.groups:
        if g.group in target_vg_indices and g.weight > 0.0:
            fitted_set.add(v.index)
            break
```

**Predict:** The cuff group exists, but every weight is zero. Can Fit Clothing start? Which vertices get a movement row?

**Answer:** The group passes the name test in `EFIT_OT_fit.poll`. The loop adds no vertices. All are frozen. `prepare_fit` passes no preserve-follow targets either. Inspect `fitted_indices` before debugging Shrinkwrap <sup>[operators.py:17](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L17-L30) · [pipeline.py:59](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L59-L76) · [L135](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L135-L155)</sup>.

To isolate zipper movement, set Follow Strength to `0`. To keep frozen points fixed through Apply, set Elastic Iterations to `0` and turn off Laplacian Smooth. These Blender effects act separately. `PreviewSmoothing._create` can invert a Preserve Group, but exclusive mode supplies no such group <sup>[preview_smoothing.py:73](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L73-L117) · [pipeline.py:145](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L145-L155) · [fit_session.py:276](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L276-L298)</sup>.

## How surface transfer works

A displacement is the change in position, `after − before`. `_proxy_displacements` must decide whether the original jacket and proxy still use matching vertex numbers. A loose vertex belongs to no face. Even one fitted loose vertex sends the calculation through the surface search <sup>[pipeline.py:262](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L262-L316)</sup>.

```mermaid
flowchart TD
    A{Any fitted vertices and faces?} -->|No| Z[Return zero raw movement]
    A -->|Yes| B[Validate corner indices]
    B --> C{Originals match the first proxy points in order?}
    C -->|Yes| D{Every fitted point on a face?}
    D -->|Yes| E[Use each point's own displacement]
    C -->|No| F[Protect preserved corners and search before the wrap]
    D -->|No| F
    F --> G{Nearest face found?}
    G -->|No| H[Leave this row at zero]
    G -->|Yes| I[Use an exact corner or average corner movements]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/pipeline.py:210-225, elastic_fit/pipeline.py:262-316 -->

The search uses a `BVHTree`, an index for finding nearby faces. `_pin_preserved_proxy_vertices` first resets a corner to its old position if a preserved original is strictly closer than any fitted original. Fitted wins ties. A reset corner still counts in the [weighted average](Math-Reference#exact-matches-and-weighted-averages). Its movement is zero <sup>[pipeline.py:210](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L210-L225) · [L283](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L283-L316)</sup>.

To debug a seam, stop in `_proxy_displacements` before the return. Compare `pre[:len(originals)]` with `originals`. On the direct path, inspect `post[vi] - originals[vi]` for the jacket vertex number `vi`. On the search path, inspect `face_idx` and `movement[row]`. Do not substitute `vi` for `row`. See [how the rows stay aligned](Pipeline-Module#how-the-rows-stay-aligned) <sup>[pipeline.py:273](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L273-L316)</sup>.

## What changes during Preview?

| Symptom | First place to look | Source |
|---|---|---|
| Fit does not start | `EFIT_OT_fit` requires two distinct meshes in the active View Layer and no live Preview. Review [Fit blockers](Troubleshooting#fit-blockers) before deleting anything. | [operators.py:11](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L11-L82) · [fit_session.py:57](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L57-L73) |
| The raw suggestion is wrong | Inspect the target, proxy resolution and vertex roles. Change these before a new fit. | `_draw_fit_settings` [panels.py:131](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L131-L143) and `_full_tab` [panels.py:411](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L411-L445) |
| The suggestion is right, but the result is wrong | Inspect `PreparedFit.evaluate`. Set Smooth Passes to `0` and disable falloff to isolate the movement. Group offsets can survive Fit Amount `0`. | [deformation.py:258](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L258-L303) · [properties.py:448](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L448-L499) |
| A loose sleeve fits too tightly | Try Pre-Fit falloff. It uses the starting gap rather than the gap after the full wrap. | `proximity_for` [deformation.py:198](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L198-L203) and `check_falloff_modes` [suite_proximity.py:392](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_proximity.py#L392-L429) |
| The coordinates look right, but the visible shape differs | Compare the mesh with and without [Preview smoothing](Live-Preview#live-smooth-modifiers). Use the controls. Do not rename or delete the effects. | `PreviewSmoothing.resolve` and `stage` [preview_smoothing.py:60](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L60-L117) |

`start` writes the first fit. `_efit_preview_update` reuses the Prepared fit without another wrap. Apply keeps the result and incorporates Preview smoothing. Cancel restores this attempt’s starting positions. Remove Fit restores a matching Saved fit without deleting modifiers <sup>[fit_session.py:83](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L83-L99) · [preview.py:33](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L33-L45) · [fit_session.py:276](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L276-L341)</sup>.

### Run the flat panel and notch cases

From the repository root, run this command with `blender` on your command path. The offline entry loads the checkout in a separate Blender process. It requests generated geometry, not your open file <sup>[_offline_entry.py:15](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/_offline_entry.py#L15-L44) · [suite_proxy_hull.py:74](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_proxy_hull.py#L74-L94)</sup>.

```sh
blender --background --factory-startup --disable-autoexec --offline-mode --python-exit-code 1 --python tests/blender_suites/_offline_entry.py -- . suite_proxy_hull.py
```

Read steps 7 and 8 separately. Step 7 compares every coordinate with the flat panel prediction. Step 8 compares the two widths. If only step 8 fails, start with `target` in `prepare_fit`, not the falloff curve <sup>[suite_proxy_hull.py:309](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_proxy_hull.py#L309-L382)</sup>.

## Related pages

- [Pipeline Module](Pipeline-Module): trace the movement of one vertex through NumPy.
- [Math Reference](Math-Reference): calculate the position that a slider change produces.
- [Live Preview](Live-Preview): find out which changes survive Apply, Cancel and Remove Fit.
