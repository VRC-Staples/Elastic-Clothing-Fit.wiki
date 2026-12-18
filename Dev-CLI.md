# Run the dev checks from a terminal

You can test the fitting code without opening your avatar. The public checkout includes a verification runner, not a command to edit your own `.blend` file. To fit your own jacket, use [the Blender panel](First-Fit#install-and-find-the-panel).

## Run a generated fit

Use a trusted [dev checkout](https://github.com/VRC-Staples/Elastic-Clothing-Fit/tree/dev) and Python 3.11. Open a terminal in the folder that contains `tools/` and `tests/`. Use Blender 5.2.5 on `PATH` or set `BLENDER_PATH` to its executable. You do not need the add-on installed. If you do not have Blender, [start with one Python test](First-Fit#run-one-test-without-blender).

```sh
python -B tools/check_project_contracts.py --check regions --check pose --log-dir artifacts/pose-review
```

Use a new folder for each report. Open `artifacts/pose-review/index.html`. Look for `Passed regions`, `Passed pose` and `Result: 2/2 selected groups passed.` `NOT RUN` means that you did not select that group. If a group fails, open its log in the same folder.

[The runner’s `main` and `run_checks`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tools/check_project_contracts.py#L364-L414) select the groups and write reports. [`run_blender`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tools/check_project_contracts.py#L103-L130) starts Blender with a disposable profile and factory settings. The [offline entry point](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tests/blender_suites/_offline_entry.py#L1-L51) runs a test script, not the installed copy.

## Check a code change

Choose the smallest case that can expose the problem. Replace the two `--check` options above with the option in the table.

| Question | Option | First case to read |
| --- | --- | --- |
| Will a bow keep its shape when I raise the gap? | `--check regions` | [`check_details`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tests/blender_suites/check_regions.py#L20-L108) |
| Will a corrective change the source jacket? | `--check pose` | [`correctives`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tests/blender_suites/check_pose.py#L305-L333) |
| Can I switch a fit slider between the original and fitted shapes? | `--check avatar` | [`fit_slider`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tests/blender_suites/check_avatar_tools.py#L56-L99) |
| What did the solver measure on the sample garment? | `--check quality` | [Fixture and limits](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/.agents/skills/elastic-clothing-fit/COVERAGE.md#L7-L19) |

For example, [`check_locked`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tests/blender_suites/check_regions.py#L226-L265) freezes one panel 4 mm above a surface. A 6 mm minimum cannot work. The test expects the last good coordinates to survive and Apply to refuse. Returning to 1 mm must allow Apply. These are test inputs, not recommended garment settings.

## Run the models and proofs

First follow the [tool setup instructions](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/.agents/skills/elastic-clothing-fit/SKILL.md#prerequisites-by-group) for TLC, Java and Lean. Run this from the same checkout:

```sh
python -B tools/check_project_contracts.py --models --check lean --log-dir artifacts/model-review
```

The runner selects the 12 TLA+ models and one Lean group. The Lean group checks 31 named theorems. You can also select one model, for example `--check preview-model`, instead of `--models`. See the [model and theorem lists](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tools/check_project_contracts.py#L41-L70).

```mermaid
flowchart TD
    A[What do you need to know?] -->|Can a sequence reach an unsafe state?| B[TLC checks a bounded model]
    A -->|Does a formula obey a rule?| C[Lean checks a proof under assumptions]
    A -->|What does ECF actually write?| D[Blender runs a generated case]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: tools/check_project_contracts.py:25-70, .agents/skills/elastic-clothing-fit/COVERAGE.md:5-28 -->

A passing model does not prove the Python implementation. A proof about an exact plane does not certify clearance on a curved body. Run the matching Blender case and inspect the actual pose. The [feature map](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/.agents/skills/elastic-clothing-fit/COVERAGE.md) lists the assumptions and limits.

## Related pages

[Read CI results](Testing#what-does-the-verification-report-tell-me) · [Fix clipping](Constrained-Fit) · [Prepare an avatar](Avatar-Tools)
