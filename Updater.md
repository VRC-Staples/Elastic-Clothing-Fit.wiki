# Updater

The updater module (`updater.py`) handles checking for new releases on GitHub, downloading them, and installing them automatically when Blender restarts. All network activity runs on background threads so it never blocks the UI.

---

## Overview of the update flow

```
Blender loads the add-on
        │
        ▼
register() calls updater.check_for_update()
        │
        ▼
Background thread queries GitHub releases API
        │
    ┌───┴──────────────┐
    │ up to date        │ available
    ▼                   ▼
Panel shows          Panel shows
"Up to date."        "Update available: vX.Y.Z"
+ Re-check button    + Download button
                            │
                     User clicks Download
                            │
                            ▼
                     Background thread streams zip to disk
                     SHA-256 verified against release notes
                            │
                            ▼
                     Panel shows "Downloading... X%"
                     (updates every ≥5% progress via timer)
                            │
                            ▼
                     Panel shows "vX.Y.Z downloaded."
                     + Save/Reopen options
                     + "Restart and Install" button
                            │
                     User clicks "Restart and Install"
                            │
                            ▼
                     Write sidecar JSON + startup script
                     → Launch new Blender process
                     → Quit current Blender
                            │
                            ▼
                     New Blender starts, loads startup script
                     → Timer fires at 2.0s:
                           reads paths from sidecar JSON
                           bpy.ops.preferences.addon_install(...)
                           bpy.ops.preferences.addon_enable(...)
                           bpy.ops.wm.save_userpref()
                           deletes zip, script, and sidecar
                     → Timer fires at 3.5s (if reopen requested):
                           bpy.ops.wm.open_mainfile(filepath=...)
```

---

## Module-level state dict

```python
_state = {
    'status':              'idle',    # idle | checking | up_to_date | available | downloading | ready | error
    'tag':                 '',        # e.g. 'v1.0.5'
    'version':             None,      # tuple e.g. (1, 0, 5)
    'url':                 '',        # download URL for the release zip
    'zip_path':            '',        # local file path once downloaded
    'progress':            0.0,       # 0.0 to 1.0 during download
    'error':               '',        # short error message
    'blender_min':         None,      # minimum Blender version required by remote release
    'blender_blocked':     False,     # True if installed Blender is below blender_min
    'blender_min_required': None,     # copy of blender_min for panel display
    'expected_sha256':     None,      # hex SHA-256 from release notes, or None
}
```

**Thread safety:** A `threading.Lock` (`_state_lock`) protects all multi-key writes so the panel draw callback never reads a partially-updated state. Single-key reads (like `_state['status']`) are atomic in CPython and do not need the lock.

`get_state()` returns `dict(_state)` — a shallow copy safe to iterate without holding the lock. `get_status()` returns `_state['status']` directly, avoiding the dict allocation for operator polls that only need the status key.

---

## Version detection

```python
def _read_installed_version():
    pkg = sys.modules.get(__package__)
    if pkg and hasattr(pkg, 'bl_info'):
        v = pkg.bl_info.get('version')
        if isinstance(v, (tuple, list)) and len(v) >= 2:
            return tuple(v)
    return (1, 0, 4)

_CURRENT_VERSION = _read_installed_version()
```

This runs once at module import time on the main thread. Background threads cannot reliably access `sys.modules` or `bpy.context`, so the version is captured early.

---

## Checking for updates

```python
def check_for_update():
    # Read bpy.* values on the main thread
    use_nightly     = p.use_nightly_channel
    dev_url_base    = p.dev_update_url.strip() if _is_dev_mode() else ''
    blender_version = bpy.app.version

    t = threading.Thread(target=_check_thread, kwargs={...}, daemon=True)
    t.start()
```

All `bpy.*` reads happen on the main thread before the thread starts. The thread function receives values as keyword arguments — it never touches `bpy.*` directly.

**Re-entry guard:** A second call while a check is in-flight is a no-op (checked via `_active_check_thread.is_alive()`).

**Headless guard:** `check_for_update()` is a no-op when `bpy.app.background` is True, because background Blender has no update panel and discards the Python environment during `load_post`, which would crash a running thread.

### `_check_thread()` — the background worker

1. **Fetch the release JSON** from the GitHub API (or dev server). Uses `_urlopen_with_retry` with exponential backoff (1s, 2s, 4s) and the `_cancel_event` for cancellable sleeps.
2. **Parse the version** with `_parse_version()` which strips leading `v`/`V` and splits on `.`.
3. **Find the zip asset** by scanning `data['assets']` for a `.zip` file.
4. **Validate the download URL** against an allowlist of trusted domains.
5. **Parse optional metadata** from release notes: `BLENDER_MIN=X.Y.Z` and `SHA256: <64 hex>`.
6. **Compare versions** to decide `'available'` vs `'up_to_date'`.

---

## Nightly channel

When `use_nightly_channel` is True, the check thread queries the `nightly` release tag instead of `latest`. Nightly builds have filenames like `ElasticClothingFit-v1.0.5-nightly-202603101031.zip`.

**Version comparison for nightlies:**
1. Compare semver tuples first.
2. If equal, compare the 12-digit build timestamp embedded in the filename against the timestamp stored in `_nightly.txt` inside the installed addon.

This allows multiple nightly builds per day to be distinguished. The `_nightly.txt` file is written during the build process and contains `<timestamp> <short-hash>`.

---

## Downloading

```python
def download_and_prepare():
    scripts_dir = bpy.utils.user_resource('SCRIPTS')  # read on main thread
    t = threading.Thread(target=_download_thread, kwargs={'scripts_dir': scripts_dir}, daemon=True)
    t.start()
```

### `_download_thread()` — the download worker

1. **Validates the tag** against `_SAFE_TAG_RE` before splicing it into a filesystem path.
2. **Streams in 64 KB chunks** to `efit_update_cache/ElasticClothingFit-{tag}.zip`.
3. **Computes SHA-256 inline** during the write loop — no second pass over the file.
4. **Size cap:** Aborts if the download exceeds 50 MB (`MAX_DOWNLOAD_BYTES`). Closes the file handle before `os.remove()` on Windows to avoid `PermissionError`.
5. **SHA-256 verification:** If the release notes contain `SHA256: <hash>`, the computed digest is compared. Mismatch → error. Missing hash → error (downloads without a hash are rejected).
6. **Progress throttling:** Redraws are scheduled only when progress changes by ≥5% to reduce UI thrash.
7. **Nightly cache refresh:** After a successful download, `panels._refresh_nightly_content()` is called so the version display updates immediately.

---

## Security

The updater implements several layers of security:

### Domain allowlist
Download URLs must start with one of:
- `https://github.com/`
- `https://objects.githubusercontent.com/`
- `https://github-releases.githubusercontent.com/`

In dev mode, `http://localhost` is also permitted.

### Redirect handler
`_AllowlistRedirectHandler` rejects HTTP redirects to untrusted domains. GitHub's CDN redirects are allowed; anything else raises an error.

### Tag validation
`_SAFE_TAG_RE = re.compile(r'^v?\d+\.\d+\.\d+')` ensures the tag matches a semver pattern before it is used in filesystem paths. Tags like `../../etc/passwd` are rejected.

### SHA-256 verification
The release notes must contain `SHA256: <64 hex chars>`. The hash is computed inline during download. If the hashes don't match, the downloaded file is deleted and an error is shown. If no hash is present in the release notes, the download is also rejected.

### Dev URL validation
`_validate_dev_url()` restricts the dev update URL to `localhost`, `127.0.0.1`, or `*.local` hosts only.

### Response size caps
- API JSON: 1 MB max (`MAX_JSON_BYTES`). A real response is ~10 KB.
- Download zip: 50 MB max (`MAX_DOWNLOAD_BYTES`).

### Cancellable retry backoff
Retry sleeps use `_cancel_event.wait(timeout=2**attempt)` instead of `time.sleep()`. When the addon unregisters, `_cancel_event.set()` is called, immediately waking any sleeping thread so it can exit cleanly.

---

## Installing and restarting

### Why a startup script?

Blender cannot reinstall its own add-ons while running — the files are locked by the running process. The solution:
1. Write a startup script + sidecar JSON.
2. Launch a new Blender process.
3. Quit the current process.
4. The new process loads the startup script, which reads paths from the sidecar and installs the addon.

### `install_and_restart(reopen_filepath='')`

**Step 1 — Write sidecar JSON**

Paths are serialised via a JSON sidecar file (`_efit_update_paths.json`), NOT embedded in the script source string. The sidecar is written atomically using `os.replace()`:

```python
sidecar_data = {
    'zip_path':        install_zip,
    'script_path':     script_path,
    'reopen_filepath': reopen_filepath or '',
    'expected_sha256': _state.get('expected_sha256'),
}
tmp_sidecar = sidecar_path + '.tmp'
with open(tmp_sidecar, 'w') as fh:
    json.dump(sidecar_data, fh)
os.replace(tmp_sidecar, sidecar_path)
```

This eliminates the path-injection vulnerability of `repr()` string embedding.

**Step 2 — Write startup script**

The script is a static template that reads paths from the sidecar at timer-callback time:

```python
def _run():
    sidecar = os.path.join(os.path.dirname(__file__), '_efit_update_paths.json')
    with open(sidecar) as f:
        d = json.load(f)
    # ... install addon from d['zip_path'], delete files ...

bpy.app.timers.register(_run, first_interval=2.0)
```

The 2.0-second delay gives Blender time to finish loading. If `reopen_filepath` is set, a second timer at 3.5s reopens the file.

**Step 3 — Launch new Blender and quit**

```python
kwargs = {}
if sys.platform == 'win32':
    kwargs['creationflags'] = (
        subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP
    )
subprocess.Popen([bpy.app.binary_path], **kwargs)
bpy.ops.wm.quit_blender()
```

On Windows, `DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP` prevents the child process from being killed when the parent exits. On macOS/Linux, child processes are automatically re-parented to init/launchd, so no special flags are needed.

A guard verifies `bpy.app.binary_path` exists before attempting `Popen`. On failure, the startup script and sidecar are cleaned up to prevent stale files from running on a manual restart.

---

## Developer testing mode

Developer mode is enabled in **Edit > Preferences > Add-ons > Elastic Clothing Fit** via the `developer_mode` toggle. When enabled:

- **Nightly channel toggle** appears in the Update tab.
- **Dev update URL** field appears if `_dev_mode` marker file exists.

The dev mode marker file (`elastic_fit/_dev_mode`) is a zero-byte file that must be manually created — it is not committed to the repository.

`_is_dev_mode()` checks for the marker file at import time. When both `developer_mode` preference and `_dev_mode` marker exist, the `dev_update_url` field is shown, allowing the update check to hit a local test server instead of GitHub.
