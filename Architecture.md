# Trace Fit Amount from the panel to the mesh

A bug report says: “The first fit looks right. Dragging Fit Amount does nothing.” Start at the point where those paths split. The slider does not call the Fit operator a second time.

The trace below uses [Classic at `8703a75`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/tree/8703a75f6d1c2428a0319d0dfc844d065dfcd23d). In the nightly build, [`_efit_preview_update`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/preview.py#L10-L37) calls [`FitSession.adjust`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/fit_session.py#L80-L115). The session resolves current weights through [`prepare_groups`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/fit_groups.py#L62-L88) and evaluates the strategy selected at Fit. [Constrained](Constrained-Fit#where-the-two-paths-diverge) adds a repair step before the mesh write.

## Three words you need

| Blender term | What to look for in Python | Source |
|---|---|---|
| **Property** | A stored value with a type, limits and sometimes an update function. `fit_amount` belongs to the scene’s `EFitProperties`. | [properties.py:334](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L334-L342) |
| **Operator** | A command. `EFIT_OT_fit.poll` decides whether it can run. `execute` starts the action or reports an error. | [operators.py:12](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L12-L75) |
| **Callback** | A function that another component calls on an event. The property’s `update` callback dispatches a change by name. | [properties.py:21](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L21-L26) · [state.py:115](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L115-L130) |

Blender passes a `context` to the add-on. `context.scene` selects a scene and its settings. `context.window_manager` holds links to the scene and garment that own the current Preview. That distinction matters if the user switches scenes. <sup>[fit_session.py:46](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L46-L54) · [L147](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L147-L171)</sup>

## Module dependency diagram

Read the arrows as calls and data flow, not Python imports. The diagram shows where to put a breakpoint for a first-fit bug versus a slider bug.

```mermaid
graph TB
    A[Fit Clothing] --> B[fit_session.start]
    B --> C[pipeline.prepare_fit]
    C --> D[New PreparedFit]
    E[Fit Amount changes] --> F[preview._efit_preview_update]
    F --> G{Matching session and safe mesh?}
    G -->|No| H[No coordinate write]
    G -->|Yes| I[Existing PreparedFit]
    D --> J[PreparedFit.evaluate]
    I --> J
    J -->|First fit| K[Stage mesh and publish Preview]
    J -->|Slider| L[Write coordinates and redraw]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/operators.py:64-75, elastic_fit/fit_session.py:64-99, elastic_fit/pipeline.py:50-76, elastic_fit/preview.py:16-57, elastic_fit/deformation.py:258-303 -->

**Design decision:** both paths share the calculation, but each caller owns the Blender writes. `prepare_fit` builds the proxy and returns data. `evaluate` can run on arrays in a host Python test. Neither operation needs to publish a half-built Preview to make the other work. <sup>[0001-shared-prepared-fit.md:1](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/docs/adr/0001-shared-prepared-fit.md#L1-L8) · [pipeline.py:50](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L50-L76)</sup>

## Data flow through a fit

### 1. Find the stored name

In `_draw_fit_settings`, the line `col.prop(p, "fit_amount")` binds a control to a setting. Search for `fit_amount` rather than the label “Fit Amount”. The declaration in `EFitProperties` gives the range `0.0` to `1.0`, the default `0.67` and `update=_on_preview_prop_update`. <sup>[panels.py:131](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L131-L143) · [properties.py:334](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L334-L342)</sup>

### 2. Cross the callback boundary

Two functions share the name `_on_preview_prop_update`. Look at the module, not just the name. These are excerpts, not standalone scripts.

In `properties.py`, the function sends a message. <sup>[properties.py:21](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L21-L22)</sup>

```python
def _on_preview_prop_update(self, context):
    state.call_handler("preview_prop_update", self, context)
```

In `preview.py`, the registered receiver starts the actual work. <sup>[preview.py:70](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L70-L71)</sup>

```python
def _on_preview_prop_update(self, context):
    _efit_preview_update(context)
```

If the first function runs but the second does not, inspect [the callback registry](Architecture#callback-registry). Searching only for direct function calls will miss the connection.

### 3. Check whether the write is safe

`_efit_preview_update` returns early during another update or when `fit_session.current(context)` finds no matching Preview. On a match, it checks Object Mode, vertex order, edge layout and modifier ownership. A failed guard is not a failed calculation. <sup>[preview.py:16](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L16-L40) · [saved_fit.py:93](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L93-L105) · [preview_smoothing.py:60](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L60-L71)</sup>

### 4. Predict one row

In the [first test](First-Fit#read-the-test-before-the-implementation), vertex 7 starts at X = 21. Its proposed movement is +2. Without proximity or other adjustments, the relevant line in `PreparedFit.evaluate` is: <sup>[deformation.py:271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L271-L278)</sup>

```python
fitted_positions = self.fitted_originals + smoothed * p.fit_amount
```

At half strength the new X is 22. At zero it is 21. At half strength again it is 22, **not 23**. The left term always comes from the prepared originals. The evaluator copies the full coordinate array and writes the fitted rows into their mesh slots. [Follow the index mapping](Pipeline-Module#how-the-rows-stay-aligned). <sup>[test_deformation.py:80](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L80-L91)</sup>

### 5. Find the side effect

Back in `_efit_preview_update`, `coordinates` has one XYZ row per clothing vertex. `ravel()` presents those rows as one sequence of numbers for Blender’s bulk write. The destination is `cloth.data`, not the body. <sup>[preview.py:38](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L38-L46) · [deformation.py:1](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L1-L8)</sup>

```python
cloth.data.vertices.foreach_set("co", coordinates.ravel())
cloth.data.update()
```

For the original bug report, inspect `coordinates` just before this write. If the array is wrong, test the inputs and calculation. If it is right, inspect the bound object and [live smoothing modifiers](Live-Preview#live-smooth-modifiers). The Fit Pipeline suite changes the real property and counts moved vertices. <sup>[suite_fit_pipeline.py:174](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L174-L188)</sup>

## Key data structures

| Owner | What it holds | When it changes | Source |
|---|---|---|---|
| `Scene.efit_props` | User choices, including the selected objects | A setting changes or the scene changes | [__init__.py:185](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L185-L194) |
| `PreparedFit` | Starting coordinates, fitted indices, movements and derived caches | A new fit constructs it. Repeated evaluations can update caches. | [deformation.py:134](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L134-L203) |
| `_Preview` | Prepared fit, smoothing ownership, optional UV snapshot, mesh identity and layout | `start` publishes it. `retire` drops the active reference. | [fit_session.py:28](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L28-L42) · [L118](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L118-L140) |
| `saved_fit` | Original coordinates on the object and matching identity data on the mesh | A fit stages them. Restore checks the mesh before writing. | [saved_fit.py:118](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L118-L141) · [L148](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L148-L190) |

**Read `start` as a transaction.** The first write happens before `_publish`. If a later setup step fails, the `ExitStack` already has a callback to put the original coordinates back. `rollback.pop_all()` releases those callbacks only after smoothing setup succeeds. When adding a new side effect, decide how to undo it before the next step can fail. <sup>[fit_session.py:76](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L76-L99)</sup>

## Registration order

Blender calls `register` when the add-on starts. The smaller property groups come before `EFitProperties` because its lists depend on them. A Python class can exist in the source yet remain unavailable in Blender if it is missing from `_classes`. <sup>[__init__.py:106](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L106-L134) · [L175](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L175-L214)</sup>

```mermaid
%%{init: {"theme":"base","themeVariables":{"actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","actorLineColor":"#8b949e","signalColor":"#8b949e","signalTextColor":"#e6edf3","background":"#161b22"}}}%%
sequenceDiagram
    autonumber
    participant B as Blender
    participant A as Add-on
    participant P as Preview
    participant U as Updater
    B->>A: Enable add-on
    A->>A: Check version and select neighbor search
    A->>B: Register settings, operators and panel
    A->>P: Bind the session and callbacks
    A->>U: Activate and request a release check
    A->>B: Schedule optional MCP startup
    B->>P: File load, Undo or Redo retires Preview
```
<!-- Sources: elastic_fit/__init__.py:93-136, elastic_fit/__init__.py:175-229, elastic_fit/fit_session.py:46-54, elastic_fit/deps.py:134-165 -->

<details>
<summary>Why an offline test may not reproduce a startup problem</summary>

Normal registration tries a [neighbor search backend](Pipeline-Module#which-part-uses-rust), requests an update check and schedules optional Blender MCP startup. `_offline_entry.main` disables those startup actions. It can load an explicitly supplied native library after registration. Test [installation](Testing#offline-does-not-always-mean-no-installation) separately. <sup>[__init__.py:138](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L138-L173) · [L181](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L181-L214) · [_offline_entry.py:22](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/_offline_entry.py#L22-L43)</sup>

</details>

## Callback registry

Search the exact string `"preview_prop_update"`. `register` associates that key with the function imported from `preview.py`. `state.call_handler` looks up the key and calls the receiver only if one exists. `unregister` removes the entry. <sup>[__init__.py:195](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L195-L220) · [state.py:115](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L115-L130)</sup>

**Try it:** Predict whether changing Elastic Iterations should hit the `foreach_set` breakpoint above.

<details>
<summary>Answer and the path to inspect</summary>

No. The property dispatches `smooth_mod_update`. Its handler calls `session.smoothing.sync` to adjust the modifiers. The viewport can change even when the base coordinates do not. <sup>[properties.py:389](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L389-L403) · [preview.py:74](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L74-L88) · [preview_smoothing.py:83](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L83-L126)</sup>

</details>

## Session cleanup

`retire()` forgets the Preview and clears the window manager links. It does **not** restore coordinates. File load, Undo and Redo use this path. `cancel()` first resolves the owned modifiers, removes them and writes the originals. Only then does it finish the session. Do not substitute one for the other. <sup>[__init__.py:95](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L95-L103) · [fit_session.py:134](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L134-L140) · [L192](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L192-L203) · [L315](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L315-L330)</sup>

## Related pages

Next: [Write a focused test](Testing#your-first-change). See also [operator routing](Operators), [fitting internals](Fitting-Pipeline) and [Preview debugging](Troubleshooting#the-slider-moves-but-the-jacket-does-not).
