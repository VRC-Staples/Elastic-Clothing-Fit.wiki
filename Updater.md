# Updater: which ZIP can Blender install?

> The code examples linked to [`8703a75`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/tree/8703a75f6d1c2428a0319d0dfc844d065dfcd23d) describe that Classic snapshot. See [the nightly guide](Home#curious-about-the-code) for current code paths.

Suppose Update shows `v9.1.0` available and `v9.0.0 downloaded.` Which release would Blender install? The downloaded one, if its bytes still match. A new search can change the offer without changing the file that Blender can install. <sup>[test_updater_attempt.py:581](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L581-L603) · [update_handoff.py:24](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/update_handoff.py#L24-L39)</sup>

Use the [offline race test](Updater#reproduce-a-late-download-offline) to investigate this behavior. Do not restart Blender or contact a release server for the exercises. The [update instructions](Updater#update-without-losing-work) below are for an actual update.

## Read the three labels

An Update attempt is one selected release and its download. A Verified archive is a ZIP that matches its advertised SHA-256 fingerprint. `_UpdateOwner.snapshot` returns three labels together. `_draw_update_tab` uses each for a different question. <sup>[GLOSSARY.md:15](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/GLOSSARY.md#L15-L16) · [0002-own-update-attempts.md:3](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/docs/adr/0002-own-update-attempts.md#L3-L9)</sup>

| Question | Field in `updater.get_state()` | Source |
|---|---|---|
| Which release does the panel offer? | `tag` identifies the release in the current state. The panel shows the offer when `status == "available"`. | [updater.py:64](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L64-L81) · [panels.py:367](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L367-L376) |
| Which release is downloading? | `transfer_tag` comes from the active attempt. Its progress can advance during another search. | [panels.py:355](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L355-L360) · [test_updater_attempt.py:393](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L393-L417) |
| Which release can I install? | `install_tag` comes from the Verified archive. `can_install()` looks for that archive, not a path or a status string. | [updater.py:77](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L77-L81) · [L218](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L218-L223) · [panels.py:389](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L389-L400) |

```mermaid
flowchart LR
    A[Search finds A] --> B[Start download A]
    B --> C[Verify A and offer installation]
    C --> D[Search finds B]
    D --> E[Offer B and keep A ready]
    E -->|Start download B| F[Withdraw A]
    F -->|B fails verification| G[Nothing ready]
    F -->|B passes verification| H[B ready]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/updater.py:124-142, elastic_fit/updater.py:161-177, tests/test_updater_attempt.py:581-603, tests/test_updater_attempt.py:724-744 -->

Try a prediction. A passed verification. A second download, B, fails its fingerprint comparison. The old `zip_path` still points to A. Can Blender install A?

No. `start_download` clears `_ready_download` when it accepts B. `test_failed_later_download_keeps_legacy_path_without_install_authority` finds A on disk but expects an empty `install_tag` and no launch. If you change the panel, use `can_install()` rather than testing whether `zip_path` contains text. <sup>[updater.py:124](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L124-L134) · [test_updater_attempt.py:724](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L724-L744)</sup>

## Reproduce a late download offline

A worker is a thread that runs a task in the background. A race occurs when the result depends on which task finishes first. Here, an old worker finishes after the user disables and re-enables the add-on. Both registrations can see the same release name. Why must the old result lose? <sup>[0002-own-update-attempts.md:3](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/docs/adr/0002-own-update-attempts.md#L3-L9) · [test_updater_attempt.py:433](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L433-L455)</sup>

From a trusted project root, use Python 3.11 with pytest installed:

```sh
python -m pytest -q tests/test_updater_attempt.py::test_unregister_cancellation_prevents_a_blocked_worker_publishing_ready
```

The `subject` fixture loads the real updater with substitute Blender services and a temporary scripts folder. `Transport.open` supplies release data and bytes from memory. Neither test case needs Blender, a live download or a real ZIP. <sup>[test_updater_attempt.py:16](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L16-L50) · [L66](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L66-L138)</sup>

### Follow the worker that finishes last

Read the `reregister=True` case first. `Response.read` sets `started` and waits for `resume`. These events put the pause inside a read. No guess about network speed or `sleep()` is necessary. <sup>[test_updater_attempt.py:53](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L53-L78) · [L433](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L433-L455)</sup>

```mermaid
%%{init: {'theme':'base','themeVariables':{'actorBkg':'#2d333b','actorBorder':'#6d5dfc','actorTextColor':'#e6edf3','actorLineColor':'#8b949e','signalColor':'#8b949e','signalTextColor':'#e6edf3','background':'#161b22'}}}%%
sequenceDiagram
    autonumber
    participant T as Test
    participant O as Update owner
    participant W as Old download worker
    T->>O: Discover A and start download
    O->>W: Pass attempt with first lifetime
    W-->>T: Signal started and wait inside read
    T->>O: Shut down and activate again
    T->>O: Discover A and request another download
    O-->>T: Available, but old worker still uses the path
    T->>W: Resume the read
    W->>W: Notice cancellation and remove partial ZIP
    T->>O: Inspect state after worker exits
    O-->>T: Empty transfer and install labels
```
<!-- Sources: tests/test_updater_attempt.py:53-63, tests/test_updater_attempt.py:433-455, elastic_fit/updater.py:86-113, elastic_fit/updater.py:483-512 -->

The test controls the order with these lines. `discover(updater)` already found A. `finished` waits for the worker to exit before the test reads the final state. <sup>[test_updater_attempt.py:91](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L91-L93) · [L434](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L434-L455)</sup>

```python
transport.resume.clear()
updater.download_and_prepare()
assert transport.started.wait(10)
updater.shutdown()
if reregister:
    updater.activate()
    discover(updater)
    assert not updater.can_download(), "Retired same-tag download still owns the shared path"
    updater.download_and_prepare()
    assert updater.get_status() == "available"
transport.resume.set()
finished(updater._owner.download_thread)
```

A lifetime is one period when the add-on stays registered. `_retire` sets its cancellation event and clears the attempt and archive. `activate` creates a new event and frees the search slot. It does not clear `download_thread`. The old worker can still write or remove the cache file. `_can_start` excludes another download until that worker exits. <sup>[updater.py:86](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L86-L113) · [L444](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L444-L458)</sup>

When the read returns, `_download_thread` sees the old event, stops and tries to remove the partial ZIP. This test expects one download request, no ZIP, no transfer label and no install action. The `reregister=False` case expects the same cleanup without a new registration. <sup>[updater.py:483](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L483-L512) · [test_updater_attempt.py:433](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L433-L455)</sup>

### What if cancellation comes after the last read?

The read loop cannot decide whether a result is still current at publication time. `complete_download` takes `_state_lock` and calls this method before it changes state: <sup>[updater.py:151](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L151-L177)</sup>

```python
def _owns_attempt(self, attempt):
    return attempt is self._attempt and attempt.lifetime is self.lifetime and not attempt.lifetime.is_set()
```

Python’s `is` compares object identity. A matching tag is not enough. The owner requires the same attempt, the same registration event and no cancellation. The lock keeps the decision and the write together. Progress and failure use the same guard. A rejected completion cannot publish a Verified archive. <sup>[updater.py:151](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L151-L177) · [L529](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L529-L533)</sup>

For a change to this guard, run `python tools/check_project_contracts.py --check updater`. `Scenario.step` can call `complete_download` directly after shutdown, even if the normal read loop would stop earlier. `check_readiness` compares the path, release, `can_install()` and `install_tag` after each event. On failure, read the numbered events through the first disagreement. The 12,870 orders cover 13 specified events, not every possible thread schedule. <sup>[check_update_attempts.py:13](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_update_attempts.py#L13-L28) · [L115](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_update_attempts.py#L115-L191) · [check_project_contracts.py:30](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L30-L33) · [L250](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L250-L265)</sup>

### Distinguish a late search from a late download

| Event order | Prediction and test | Source |
|---|---|---|
| A downloads. In the same registration, a search finds B. | A still uses A’s fingerprint. When A finishes, `complete_download` sets the current release back to A. Trace `test_later_discovery_does_not_replace_the_active_release_digest`. | [updater.py:124](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L124-L142) · [L169](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L169-L177) · [test_updater_attempt.py:346](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L346-L362) |
| An old search pauses. A new registration finds B. The old search returns A. | B stays visible. `publish_check` rejects the old lifetime. Trace `test_fresh_registration_discovers_before_retired_worker_finishes`. | [updater.py:136](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L136-L149) · [test_updater_attempt.py:458](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L458-L486) |

## Update without losing work

Only use this procedure when you intend to update. Restart and Install starts another Blender process and asks the current one to quit. The new process can overwrite the add-on and save Blender preferences. <sup>[updater.py:605](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L605-L620) · [update_handoff.py:24](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/update_handoff.py#L24-L39)</sup>

1. Finish [Preview](Live-Preview) with Apply to keep the fit or Cancel to discard it. Preview locks the tabs. If `Preview smoothing changed.` appears, use Apply or Cancel to see the expected name. Free that name and restore it on the original modifier. If you cannot restore the modifier, undo back to before Fit. <sup>[panels.py:461](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L461-L493) · [preview_smoothing.py:60](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L60-L71)</sup>
2. Save your `.blend` file yourself. Keep a separate copy if you need the original jacket.
3. In the 3D Viewport sidebar, open .Staples. ECF → Elastic Clothing Fit → Update. Read the Addon and Blender versions. <sup>[state.py:4](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L4) · [panels.py:448](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L448-L457) · [L317](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L317-L342)</sup>
4. Wait for any search or download to finish. Enabling the add-on starts a search outside background Blender. For another search, use Check for Updates, the refresh icon or Re-check. <sup>[__init__.py:207](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L207-L212) · [updater.py:341](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L341-L360) · [panels.py:355](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L355-L387)</sup>
5. If the offer matches your choice, select Download. Wait for `downloaded.` Read the release name on that line, even if it was already there. The ZIP is ready, not installed. <sup>[panels.py:367](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L367-L400)</sup>
6. Review the file options below. Make sure that your latest edits are on disk before you select Restart and Install. <sup>[operators.py:415](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L415-L421)</sup>
7. After the restart, read the Addon version again. Blender can reopen your file even after an installation error. <sup>[update_handoff.py:32](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/update_handoff.py#L32-L53)</sup>

### Save and reopen are separate choices

| File state | What `EFIT_OT_install_restart.execute` does | Source |
|---|---|---|
| Untitled | The panel warns but still offers restart. There is no path to save or reopen. Save manually first. | [panels.py:389](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L389-L400) · [operators.py:415](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L415-L421) |
| Named, with unsaved changes | Save current file before restarting calls `save_mainfile()`. The operator does not inspect its return value. | [operators.py:415](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L415-L421) |
| Named, with or without changes | Reopen file after update passes the file path to the new process. It does not save anything. | [operators.py:417](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L417-L420) · [update_handoff.py:48](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/update_handoff.py#L48-L53) |

Both options default to on. With saving off and reopening on, Blender can only load the last version on disk. Unsaved cuff edits can disappear. <sup>[properties.py:561](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L561-L568) · [operators.py:415](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L415-L421)</sup>

## Stable or nightly?

A channel is the release series to search. Use stable for ordinary work. Nightly contains development changes and can be unstable. Use a project copy. <sup>[properties.py:570](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L570-L574)</sup>

To expose the nightly option, open Edit → Preferences → Add-ons → .Staples. Elastic Clothing Fit. Enable Developer Mode. In Update, turn on Nightly Dev Build (Possibly Unstable). To return to stable searches, turn that option off. It belongs to the scene. Disabling Developer Mode alone does not switch channels. <sup>[__init__.py:24](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L24-L31) · [properties.py:592](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L592-L605) · [panels.py:344](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L344-L353) · [updater.py:352](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L352-L360)</sup>

Request a new search after changing channels. The switch does not replace a downloaded ZIP. If the wrong ZIP is ready and no search button appears, do not restart. Save your work, then disable and re-enable the add-on. This clears the install choice and starts a fresh search. Read the channel again before downloading. <sup>[panels.py:359](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L359-L400) · [updater.py:86](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L86-L100) · [__init__.py:207](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L207-L219)</sup>

`_check_thread` normally requests GitHub’s `latest` release or the `nightly` tag. `_select_asset` reads the stable tag or the nightly ZIP name. `_read_installed_version` reads `bl_info`. `_installed_nightly_ts` reads `_nightly.txt`. The panel shows the nightly date and short revision when available. <sup>[updater.py:247](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L247-L262) · [L288](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L288-L297) · [L405](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L405-L425) · [_release.py:49](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/_release.py#L49-L70) · [panels.py:321](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L321-L335)</sup>

Predict the offer for an installed `1.0.6` nightly. Stable `1.0.5` is older, so the updater declines it. Stable `1.0.6` qualifies because the channel changes. Another `1.0.6` nightly needs a later build timestamp. A higher version qualifies regardless of timestamp. Replacing a stable ZIP at the same version does not trigger a stable-to-stable update. <sup>[_release.py:30](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/_release.py#L30-L34) · [L89](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/_release.py#L89-L102)</sup>

To test the rule offline, run `python -m pytest -q tests/test_updater_release.py -k compares_installed_channel`. Each row supplies the requested channel, installed channel, remote version, two timestamps and expected status. The fixture fixes the installed version at `1.0.4`. <sup>[test_updater_release.py:13](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_release.py#L13-L22) · [L94](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_release.py#L94-L122)</sup>

## When the update stops

| Symptom | Next step | Source |
|---|---|---|
| `Requires Blender … or later.` | Use a compatible Blender version first. The release can appear even when the download is blocked. | [updater.py:108](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L108-L113) · [test_updater_attempt.py:420](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L420-L430) |
| Network error | Try Again starts a new search, not an installation. | [panels.py:378](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L378-L387) · [operators.py:369](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L369-L383) |
| Missing or mismatched SHA-256 | Do not install the cached ZIP by hand. The updater cannot match it to the published fingerprint. | [updater.py:514](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L514-L533) |
| `Downloaded zip not found` | Search and download again. A missing archive removes the install action. | [test_updater_attempt.py:653](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L653-L664) |
| Blender reopens with the wrong version | Look for `[ECF] Update could not finish:` in Blender’s console. Make sure that the add-on is enabled before retrying. | [update_handoff.py:32](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/update_handoff.py#L32-L53) |

### Why verify the same file twice?

The cache file can change between download and restart. `_AllowlistRedirectHandler` restricts redirects. `_download_thread` limits the ZIP to 50 MiB and compares its SHA-256 with the selected release. A match tells you that the bytes match the release notes, not that the build is bug-free. <sup>[updater.py:271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L271-L285) · [L316](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L316-L322) · [L467](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L467-L533) · [release_metadata.py:42](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/release_metadata.py#L42-L61)</sup>

```mermaid
flowchart TB
    A[Verified archive] --> B[Write startup script and JSON request]
    B --> C{Same archive still ready?}
    C -->|No| D[Remove startup files and stop]
    C -->|Yes| E[Launch Blender and request quit]
    E --> F[Copy ZIP into a temporary folder]
    F --> G{Size and fingerprint valid?}
    G -->|No| H[Report error without installing]
    G -->|Yes| I[Install the copy and enable the add-on]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/updater.py:563-620, elastic_fit/update_handoff.py:10-47 -->

`install_and_restart` writes the path, expected fingerprint, size limit and optional reopen path. It compares the archive object again before launch. In the new process, `_stage_verified_archive` hashes the bytes as it copies them. `_run` installs that private copy, not the original cache path. <sup>[updater.py:570](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/updater.py#L570-L620) · [update_handoff.py:10](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/update_handoff.py#L10-L39)</sup>

To test this without launching Blender, run:

```sh
python -m pytest -q tests/test_updater_attempt.py::test_restart_installs_only_verified_bytes
```

The test replaces process launch, Blender timers, preferences and installation. It calls the startup callback itself. In the unchanged case, the substitute installer must receive A’s bytes. In `changed-after-handoff`, the test overwrites the temporary archive with B. The installer must receive nothing. Both cases require an empty startup folder afterward. <sup>[test_updater_attempt.py:606](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_updater_attempt.py#L606-L632)</sup>

## Related pages

[First Fit](First-Fit) · [Panel UI](Panel-UI) · [Troubleshooting](Troubleshooting) · [Testing](Testing)
