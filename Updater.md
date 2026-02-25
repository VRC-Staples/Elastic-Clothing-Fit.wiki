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
                            │
                            ▼
                     Panel shows "Downloading... X%"
                     (updates every chunk via timer)
                            │
                            ▼
                     Panel shows "vX.Y.Z downloaded."
                     + Save/Reopen options
                     + "Restart and Install" button
                            │
                     User clicks "Restart and Install"
                            │
                            ▼
                     Write one-shot startup script
                     → Launch new Blender process
                     → Quit current Blender
                            │
                            ▼
                     New Blender starts, loads startup script
                     → Timer fires at 2.0s:
                           bpy.ops.preferences.addon_install(...)
                           bpy.ops.preferences.addon_enable(...)
                           bpy.ops.wm.save_userpref()
                           delete zip (if downloaded)
                           delete startup script
                     → Timer fires at 3.5s (if reopen requested):
                           bpy.ops.wm.open_mainfile(filepath=...)
```

---

## Module-level state dict

```python
_state = {
    'status':   'idle',   # idle | checking | up_to_date | available | downloading | ready | error
    'tag':      '',       # e.g. 'v1.0.5' - the version string from GitHub
    'version':  None,     # tuple e.g. (1, 0, 5)
    'url':      '',       # download URL for the release zip
    'zip_path': '',       # local file path once downloaded
    'progress': 0.0,      # 0.0 to 1.0 during download
    'error':    '',       # short error message if something went wrong
}
```

`get_state()` returns a reference to this dict. The panel reads it every redraw to decide what to show.

**Why a module-level dict instead of instance variables?**
`updater.py` has no class. All the state lives in a single module-level dict so that background threads (which have no `self`) can write to it directly. Background threads call `_state['status'] = 'downloading'` without needing a reference to any object.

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

This runs *once at module import time* on the main thread. Background threads cannot reliably access `sys.modules` or `bpy.context`, so the version is captured here where the environment is fully loaded. The fallback `(1, 0, 4)` ensures the variable always has a valid value even if the package metadata is not available.

---

## Checking for updates

```python
def check_for_update():
    _state['status'] = 'checking'
    _state['error']  = ''
    _schedule_redraw()

    t = threading.Thread(target=_check_thread, daemon=True)
    t.start()
```

`daemon=True` means the thread will be killed automatically when Blender quits, so it does not prevent Blender from closing.

### `_check_thread()` - the background worker

1. **Read dev overrides** - wrapped in `try/except` because `bpy.context` is not thread-safe. If it fails, the dev flags default to False.

2. **Query GitHub API:**
   ```python
   req = urllib.request.Request(
       "https://api.github.com/repos/VRC-Staples/Elastic-Clothing-Fit/releases/latest",
       headers={'User-Agent': 'ElasticClothingFit-Updater'},
   )
   with urllib.request.urlopen(req, timeout=10) as resp:
       data = json.loads(resp.read().decode('utf-8'))
   ```
   The `User-Agent` header is required by GitHub's API - requests without one are rejected.

3. **SSL fallback** - If the first request fails with an SSL error, it retries with certificate verification disabled:
   ```python
   ctx = ssl.create_default_context()
   ctx.check_hostname = False
   ctx.verify_mode    = ssl.CERT_NONE
   ```
   This handles systems with outdated CA certificate stores. It is a known trade-off.

4. **Parse the version:**
   ```python
   def _parse_version(tag):
       tag   = tag.lstrip('vV').strip()   # strip leading 'v' or 'V'
       parts = tag.split('.')
       return tuple(int(p) for p in parts)  # e.g. 'v1.0.5' → (1, 0, 5)
   ```

5. **Find the zip asset:**
   ```python
   for asset in data.get('assets', []):
       if asset.get('name', '').endswith('.zip'):
           zip_url = asset.get('browser_download_url', '')
           break
   ```

6. **Compare versions:**
   ```python
   if remote_version > current:
       _state['status'] = 'available'
   else:
       _state['status'] = 'up_to_date'
   ```
   Tuple comparison in Python is lexicographic: `(1, 0, 5) > (1, 0, 4)` is True.

7. **Schedule a redraw** so the panel reflects the new status.

---

## Downloading

```python
def download_and_prepare():
    _state['status']   = 'downloading'
    _state['progress'] = 0.0
    _schedule_redraw()

    t = threading.Thread(target=_download_thread, daemon=True)
    t.start()
```

### `_download_thread()` - the download worker

The zip is saved to a dedicated cache directory inside Blender's user scripts folder:

```python
scripts_dir = bpy.utils.user_resource('SCRIPTS')
cache_dir   = os.path.join(scripts_dir, 'efit_update_cache')
os.makedirs(cache_dir, exist_ok=True)
zip_path    = os.path.join(cache_dir, f'ElasticClothingFit-{tag}.zip')
```

`bpy.utils.user_resource('SCRIPTS')` returns the path to the user's Blender scripts directory (e.g. `C:\Users\Name\AppData\Roaming\Blender Foundation\Blender\4.x\scripts`).

The download streams in 64 KB chunks:

```python
chunk_size = 65536
with open(zip_path, 'wb') as fh:
    while True:
        chunk = resp.read(chunk_size)
        if not chunk:
            break
        fh.write(chunk)
        downloaded += len(chunk)
        if total > 0:
            _state['progress'] = downloaded / total
        _schedule_redraw()   # update the % in the panel after each chunk
```

`resp.headers.get('Content-Length', 0)` gives the total file size for the progress calculation. If the server does not send a Content-Length header, `total` will be 0 and progress will stay at 0.0 throughout.

On any exception, the partial file is deleted and status is set to `'error'`.

---

## Scheduling redraws from background threads

Blender's UI is not thread-safe. You cannot call `area.tag_redraw()` from a background thread - it would corrupt Blender's internal state. Instead, the updater uses Blender's timer system to run the redraw on the main thread:

```python
def _schedule_redraw():
    def _do_redraw():
        for window in bpy.context.window_manager.windows:
            for area in window.screen.areas:
                if area.type == 'VIEW_3D':
                    area.tag_redraw()
        return None   # returning None unregisters the timer

    try:
        bpy.app.timers.register(_do_redraw, first_interval=0.0)
    except Exception:
        pass
```

`bpy.app.timers.register(..., first_interval=0.0)` schedules the function to run on the next main-thread frame, which is safe. The function returns `None` to unregister itself after running once.

This is called after every 64 KB chunk during download, so the percentage shown in the panel updates live.

---

## Installing and restarting

### Why a startup script?

Blender cannot reinstall its own add-ons while it is running - the files are locked by the running process. The solution is:

1. Write a startup script that will install the add-on.
2. Launch a new Blender process.
3. Quit the current Blender process.
4. When the new process starts, it loads the startup script, which installs the add-on.
5. The startup script deletes itself so it does not run again on subsequent launches.

### `install_and_restart(reopen_filepath='')`

**Step 1: Determine which zip to install**

```python
if dev_mode and local_zip:
    install_zip     = local_zip         # use the user-specified local file
    using_local_zip = True
else:
    install_zip = _state.get('zip_path', '')   # use the downloaded file
```

In dev testing mode with a local zip specified, the local zip is used. This allows testing the install pipeline without needing a real GitHub download.

**Step 2: Write the startup script**

The script is written as a Python string using `repr()` for file paths, which safely handles backslashes on Windows:

```python
startup_dir = os.path.join(bpy.utils.user_resource('SCRIPTS'), 'startup')
os.makedirs(startup_dir, exist_ok=True)
script_path = os.path.join(startup_dir, '_efit_pending_update.py')
```

The script content (written as a string literal):

```python
script_src = (
    "import bpy, os\n"
    "\n"
    "def _run():\n"
    f"    zip_path    = {repr(install_zip)}\n"     # repr() escapes backslashes
    f"    script_path = {repr(script_path)}\n"
    "    if os.path.exists(zip_path):\n"
    "        bpy.ops.preferences.addon_install(overwrite=True, filepath=zip_path)\n"
    "        bpy.ops.preferences.addon_enable(module='elastic_fit')\n"
    "        bpy.ops.wm.save_userpref()\n"
    "        try: os.remove(zip_path)\n"          # delete zip (unless it's the local dev zip)
    "        except: pass\n"
    "    try: os.remove(script_path)\n"            # always delete the script itself
    "    except: pass\n"
    "\n"
    "bpy.app.timers.register(_run, first_interval=2.0)\n"   # run 2 seconds after startup
)
```

The `first_interval=2.0` delay gives Blender time to finish loading before the install runs. Without the delay, `bpy.ops.preferences.addon_install` would be called before Blender is fully initialized and would fail.

If `reopen_filepath` is set, a second timer is added to the script:

```python
reopen_block = (
    "\n"
    "def _reopen():\n"
    f"    bpy.ops.wm.open_mainfile(filepath={repr(reopen_filepath)})\n"
    "\n"
    "bpy.app.timers.register(_reopen, first_interval=3.5)\n"
)
```

The 3.5-second delay ensures the add-on install (at 2.0s) has completed before the file is reopened.

**Step 3: Launch new Blender and quit**

```python
kwargs = {}
if sys.platform == 'win32':
    kwargs['creationflags'] = (
        subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP
    )
subprocess.Popen([bpy.app.binary_path], **kwargs)
bpy.ops.wm.quit_blender()
```

`bpy.app.binary_path` is the full file path to the Blender executable that is currently running. For example on Windows it might be `C:\Program Files\Blender Foundation\Blender 4.1\blender.exe`, on macOS `/Applications/Blender.app/Contents/MacOS/Blender`, and on Linux `/usr/bin/blender`.

`subprocess.Popen` starts the new process without waiting for it to finish (it is non-blocking). `bpy.ops.wm.quit_blender()` then exits the current process.

**Why the Windows-specific flags?**

On Windows, every process belongs to a *Job Object*. By default, when Blender starts a child process with `subprocess.Popen`, that child inherits the parent's Job Object. When the parent process is killed (which is exactly what `quit_blender()` does), Windows automatically terminates all child processes in the same Job Object. This means the new Blender instance would be killed before it even finished loading.

`DETACHED_PROCESS` tells Windows to not attach the child to the parent's console or job. `CREATE_NEW_PROCESS_GROUP` creates a completely new process group for the child. Together, they ensure the new Blender instance is a fully independent process that survives the parent quitting.

On macOS and Linux, child processes are automatically re-parented to the system init process (PID 1 or launchd) when their parent exits, so they always survive. No special flags are needed.

The `**kwargs` pattern passes the flags only on Windows:
```python
# On Windows:  Popen([path], creationflags=DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP)
# On macOS/Linux: Popen([path])   -- kwargs is empty, so nothing extra is passed
```

---

## Developer testing mode

The dev mode is enabled in **Edit > Preferences > Add-ons > Elastic Clothing Fit**. When enabled, a section appears at the bottom of the panel updates box with three overrides:

### `dev_local_zip`
A file path to a local `.zip` file. When set, `install_and_restart()` uses this zip instead of the downloaded GitHub zip. Allows testing the full install pipeline without a network connection or a published release.

### `dev_override_newer`
Forces `_check_thread` to report `status = 'available'` regardless of the actual version comparison. Useful for testing the "update available" UI state without needing GitHub to actually have a newer version.

### `dev_override_uptodate`
Forces `status = 'up_to_date'`. Useful for testing the up-to-date UI state.

Both overrides only apply when `dev_update_testing` is True. In normal mode, the real version comparison is always used.

**Note:** Even in dev mode, the add-on still hits the GitHub API for the version check (to test the network path). The overrides only affect what status is reported after the API call succeeds.
