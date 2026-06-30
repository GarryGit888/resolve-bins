#!/usr/bin/env python3
"""
DaVinci Resolve Media Pool Bin Creator
Recursively creates folder structure in DaVinci Resolve's Media Pool.
"""

import sys
import json
import os

LOG_FILE = os.path.expanduser("~/Library/Application Support/resolve-bins/python_debug.log")

def log(msg):
    try:
        os.makedirs(os.path.dirname(LOG_FILE), exist_ok=True)
        with open(LOG_FILE, "a") as f:
            f.write(f"{msg}\n")
    except:
        pass

RESOLVE_SCRIPT_PATH = "/Library/Application Support/Blackmagic Design/DaVinci Resolve/Developer/Scripting/Modules"

log(f"Starting Python script")
log(f"Python executable: {sys.executable}")
log(f"Adding path: {RESOLVE_SCRIPT_PATH}")

if RESOLVE_SCRIPT_PATH not in sys.path:
    sys.path.insert(0, RESOLVE_SCRIPT_PATH)

log(f"sys.path: {sys.path}")


def get_resolve():
    """Get DaVinci Resolve instance with timeout."""
    import threading

    log("Attempting to import DaVinciResolveScript")
    result = [None]
    error = [None]

    def _connect():
        try:
            import DaVinciResolveScript as dvr
            log("Import successful, calling scriptapp('Resolve')")
            resolve = dvr.scriptapp("Resolve")
            log(f"Resolve object: {resolve}")
            result[0] = resolve
        except Exception as e:
            log(f"Error in thread: {e}")
            error[0] = e

    thread = threading.Thread(target=_connect)
    thread.daemon = True
    thread.start()
    thread.join(timeout=5)

    if thread.is_alive():
        log("Timeout: scriptapp('Resolve') took too long")
        return None

    if error[0]:
        log(f"Error: {error[0]}")
        return None

    return result[0]


def create_bins_recursive(media_pool, parent_folder, nodes):
    """Recursively create bins in DaVinci Resolve Media Pool."""
    created = 0
    for node in nodes:
        name = node.get("name", "Untitled")
        new_folder = media_pool.AddSubFolder(parent_folder, name)
        if new_folder:
            created += 1
            children = node.get("children", [])
            if children:
                created += create_bins_recursive(media_pool, new_folder, children)
        else:
            log(f"WARNING: Failed to create bin '{name}'")
    return created


def check_status():
    """Check DaVinci Resolve connection status."""
    log("check_status called")
    resolve = get_resolve()
    if not resolve:
        log("No resolve object found")
        print(json.dumps({
            "connected": False,
            "projectName": None,
            "error": "DaVinci Resolve not running"
        }))
        return

    try:
        log("Getting ProjectManager")
        project_manager = resolve.GetProjectManager()
        if not project_manager:
            log("No project manager")
            print(json.dumps({
                "connected": True,
                "projectName": None,
                "error": "Cannot access Project Manager"
            }))
            return

        log("Getting current project")
        current_project = project_manager.GetCurrentProject()
        if not current_project:
            log("No current project")
            print(json.dumps({
                "connected": True,
                "projectName": None,
                "error": "No project open"
            }))
            return

        project_name = current_project.GetName()
        log(f"Project found: {project_name}")
        print(json.dumps({
            "connected": True,
            "projectName": project_name,
            "error": None
        }))
    except Exception as e:
        log(f"Exception: {e}")
        print(json.dumps({
            "connected": False,
            "projectName": None,
            "error": str(e)
        }))


def apply_template(template_name, bins):
    """Apply template bins to current DaVinci Resolve project."""
    resolve = get_resolve()
    if not resolve:
        log("ERROR: DaVinci Resolve not running")
        print("ERROR: DaVinci Resolve not running", file=sys.stderr)
        sys.exit(1)

    try:
        project_manager = resolve.GetProjectManager()
        current_project = project_manager.GetCurrentProject()
        if not current_project:
            log("ERROR: No project open")
            print("ERROR: No project open", file=sys.stderr)
            sys.exit(1)

        media_pool = current_project.GetMediaPool()
        root_folder = media_pool.GetRootFolder()

        project_name = current_project.GetName()
        log(f"Applying template '{template_name}' to project: {project_name}")

        count = create_bins_recursive(media_pool, root_folder, bins)
        log(f"SUCCESS: Created {count} bins")
        print(f"SUCCESS: Created {count} bins in '{project_name}'")
    except Exception as e:
        log(f"ERROR: {e}")
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)


def main():
    log(f"main() called with args: {sys.argv}")

    if len(sys.argv) > 1 and sys.argv[1] == "--check-status":
        check_status()
        return

    raw = sys.stdin.read()
    log(f"stdin data length: {len(raw)}")

    if not raw.strip():
        log("ERROR: No input data")
        print("ERROR: No input data", file=sys.stderr)
        sys.exit(1)

    try:
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        log(f"ERROR: Invalid JSON: {e}")
        print(f"ERROR: Invalid JSON: {e}", file=sys.stderr)
        sys.exit(1)

    template_name = data.get("templateName", "Untitled")
    bins = data.get("bins", [])

    if not bins:
        log("ERROR: No bins to create")
        print("ERROR: No bins to create", file=sys.stderr)
        sys.exit(1)

    apply_template(template_name, bins)


if __name__ == "__main__":
    main()
