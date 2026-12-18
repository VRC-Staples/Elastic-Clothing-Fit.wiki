# Elastic Clothing Fit

This wiki covers the [nightly build from `dev`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/releases/tag/nightly). For the [stable release](https://github.com/VRC-Staples/Elastic-Clothing-Fit/releases/latest), read the [patch notes](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/dev/PATCH_NOTES.md) before following a nightly workflow.

**Start here: [Run your first test](First-Fit).** You need basic Python and a checkout. If you use Blender, [install the nightly ZIP](First-Fit#install-and-find-the-panel) and try a fit on a copy.

## What are you trying to do?

| If you have… | Start here | You should be able to… |
|---|---|---|
| A fresh checkout | [Run a small test](First-Fit#run-one-test-without-blender) | Predict which two vertices move. |
| A sleeve that clips after smoothing | [Try Constrained](Constrained-Fit) | Choose a minimum gap and check the result in one pose. |
| A bow that flattens | [Mark a rigid detail](Avatar-Tools#keep-a-bow-from-flattening) | Keep each bow separate from its strap. |
| A fitted jacket | [Save a slider and export](Avatar-Tools#save-the-fit-as-a-slider) | Keep both shapes in the mesh. |
| A terminal and a checkout | [Run the dev checks](Dev-CLI) | Read a report without opening your avatar. |
| A feature request | [Trace Fit Amount](Architecture) | Decide whether to change a panel, a property or the calculation. |
| A proposed fix | [Write a test](Testing#your-first-change) | Calculate the expected result without calling the function under test. |
| A bug report | [Debug a failed fit](Troubleshooting) | Find the first place where the result differs from the report. |
| A failing workflow | [Read the Blender result](Testing#how-to-read-a-blender-result) | Separate a setup failure from a failed assertion. |

## Quick overview

Why does a jacket return to the same shape when you move Fit Amount from 50% to 0% and back? **Fit Clothing** measures movement on a temporary mesh called a proxy. Each edit starts from the prepared coordinates rather than the previous slider result. Preview writes the result to the actual garment. See [`prepare_fit`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/pipeline.py#L27-L62), [`PreparedFit.evaluate`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/deformation.py#L283-L331) and [`FitSession.adjust`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/fit_session.py#L80-L115).

```mermaid
flowchart TD
    A[Fit Clothing] --> B[Measure a temporary proxy]
    B --> C[Prepared fit: originals and movements]
    D[Current slider values] --> E[Evaluate positions]
    C --> E
    E --> F[Write to the clothing mesh]
    F -->|Adjust| D
    F -->|Cancel| G[Restore starting positions]
    F -->|Apply| H[Keep this shape]
    H -->|Remove Fit if still compatible| I[Restore the Saved fit]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/pipeline.py:27-62, elastic_fit/fit_session.py:80-115, elastic_fit/fit_session.py:350-424 -->

## Key concepts

Three things can look like “the fit” in a debugger. Check which one you are holding before changing it.

| Data | What it answers | Source |
|---|---|---|
| **Prepared fit** | What were the starting coordinates and measured movements? | [`PreparedFit.evaluate`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/deformation.py#L283-L331) |
| **Live Preview** | Which scene, object, mesh and modifiers can a slider edit now? | [`FitSession.status`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/fit_session.py#L48-L79) and [`current`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/fit_session.py#L236-L262) |
| **Saved fit** | Can Remove Fit safely restore the earlier coordinates, even after reopening a file? | `stage_preview` and `restore_coordinates` [saved_fit.py:118](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L118-L141) · [L177](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L177-L190) |

A file can have a Saved fit without a live Preview. That explains why **Remove Fit** can work after reopening while the old sliders cannot resume. [Follow the lifecycle](Live-Preview#when-preview-mode-ends).

## Curious about the code?

The nightly guides follow [the tested `dev` revision `f389c49`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/tree/f389c49feca022f052732518d4eac12b12cb0281). The [build passed on four Blender versions](https://github.com/VRC-Staples/Elastic-Clothing-Fit/actions/runs/50222218041). The nightly download changes with each successful build.

The detailed Classic code examples use [the earlier `8703a75` snapshot](https://github.com/VRC-Staples/Elastic-Clothing-Fit/tree/8703a75f6d1c2428a0319d0dfc844d065dfcd23d). For the current callback path, start at [`FitSession.adjust`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/fit_session.py#L80-L115). For solver selection, read [`strategy_for`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/fit_strategy.py#L41-L51).

| Change | Open first | Then read |
|---|---|---|
| A hidden or disabled control | [Panels](Panel-UI) | [Properties](Properties) and [operators](Operators) |
| Incorrect shape on the first fit | [Proxy construction](Fitting-Pipeline) | [Array mapping](Pipeline-Module) and [worked calculations](Math-Reference) |
| Correct first fit, wrong slider result | [The callback path](Architecture#data-flow-through-a-fit) | [Preview and recovery](Live-Preview) |
| A split mesh or misplaced rig | [Tools](Tools) | [Geometry checks](Testing#choose-the-smallest-check) |
| A stale or rejected download | [Updater](Updater) | [Release checks](Testing#what-goes-into-a-release) |

> **Working with v1.0.6?** Use a copy. That release can delete clothing modifiers and other mesh objects whose names start with `EFit_`. Compare the older [Fit](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/0df9f53f5f633ee4296a34ae097a176f96c7c8e2/elastic_fit/operators.py#L106-L125) and [Remove Fit](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/0df9f53f5f633ee4296a34ae097a176f96c7c8e2/elastic_fit/operators.py#L417-L453) with the [development safeguards](First-Fit#before-you-click-fit-clothing). The version number alone does not identify the code. <sup>[PATCH_NOTES.md:3](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/PATCH_NOTES.md#L3-L15)</sup>
