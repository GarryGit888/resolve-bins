#!/usr/bin/env python3
"""
DaVinci Resolve Media Pool Bin Creator
Recursively creates folder structure in DaVinci Resolve's Media Pool and
supports timeline planning markers.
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


def create_material_parent_bin(media_pool, root_folder, parent_name):
    folder = media_pool.AddSubFolder(root_folder, parent_name)
    if not folder:
        raise RuntimeError(f"Failed to create parent material bin '{parent_name}'")
    return folder


def get_current_project():
    resolve = get_resolve()
    if not resolve:
        raise RuntimeError("DaVinci Resolve not running")

    project_manager = resolve.GetProjectManager()
    if not project_manager:
        raise RuntimeError("Cannot access Project Manager")

    current_project = project_manager.GetCurrentProject()
    if not current_project:
        raise RuntimeError("No project open")

    return current_project


def get_current_timeline_info_dict():
    project = get_current_project()
    timeline = project.GetCurrentTimeline()
    if not timeline:
        raise RuntimeError("No timeline open")

    start_frame = int(float(timeline.GetStartFrame()))
    end_frame = int(float(timeline.GetEndFrame()))
    total_frames = max(0, end_frame - start_frame + 1)
    frame_rate_value = (
        project.GetSetting("timelineFrameRate")
        or project.GetSetting("timelinePlaybackFrameRate")
        or project.GetSetting("videoMonitorFormat")
        or "0"
    )
    try:
        frame_rate = float(str(frame_rate_value).split()[0])
    except Exception:
        frame_rate = 0.0

    duration_seconds = (float(total_frames) / frame_rate) if frame_rate > 0 else None

    return {
        "connected": True,
        "projectName": project.GetName(),
        "timelineName": timeline.GetName(),
        "startFrame": start_frame,
        "endFrame": end_frame,
        "frameRate": frame_rate,
        "totalFrames": total_frames,
        "durationSeconds": duration_seconds,
        "error": None,
    }


def delete_material_plan_markers(timeline, marker_prefix):
    markers = timeline.GetMarkers() or {}
    deleted = 0
    for frame_id, info in list(markers.items()):
        custom_data = ""
        if isinstance(info, dict):
            custom_data = info.get("customData", "") or ""

        if isinstance(custom_data, str) and custom_data.startswith(marker_prefix):
            if timeline.DeleteMarkerAtFrame(float(frame_id)):
                deleted += 1

    return deleted


def allocate_segment_frames(segments, total_frames):
    allocated = []
    remaining = int(total_frames)

    for index, segment in enumerate(segments):
        is_last = index == len(segments) - 1
        ratio = max(0.0, float(segment.get("ratio", 0)))

        if is_last:
            duration = remaining
        else:
            duration = int(total_frames * ratio)
            min_remaining_for_rest = len(segments) - index - 1
            duration = max(1, min(duration, remaining - min_remaining_for_rest))

        allocated.append(duration)
        remaining -= duration

    return allocated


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


def create_material_bins(payload):
    template_name = payload.get("templateName", "Untitled")
    parent_bin_name = payload.get("parentBinName", "").strip()
    nodes = payload.get("nodes", [])

    if not parent_bin_name:
        print("ERROR: parentBinName is required", file=sys.stderr)
        sys.exit(1)

    if not nodes:
        print("ERROR: No nodes to create", file=sys.stderr)
        sys.exit(1)

    try:
        current_project = get_current_project()
        media_pool = current_project.GetMediaPool()
        root_folder = media_pool.GetRootFolder()
        parent_folder = create_material_parent_bin(media_pool, root_folder, parent_bin_name)
        count = create_bins_recursive(media_pool, parent_folder, nodes)
        print(f"SUCCESS: Created material plan bin '{parent_bin_name}' from '{template_name}' with {count} child bins")
    except Exception as e:
        log(f"ERROR create_material_bins: {e}")
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)


def get_current_timeline_info():
    try:
        print(json.dumps(get_current_timeline_info_dict()))
    except Exception as e:
        log(f"ERROR get_current_timeline_info: {e}")
        print(json.dumps({
            "connected": False,
            "projectName": None,
            "timelineName": None,
            "startFrame": None,
            "endFrame": None,
            "frameRate": None,
            "totalFrames": None,
            "durationSeconds": None,
            "error": str(e),
        }))


def apply_material_plan_markers(payload):
    marker_prefix = "resolve-bins:material-plan:"
    try:
        current_project = get_current_project()
        timeline = current_project.GetCurrentTimeline()
        if not timeline:
            raise RuntimeError("No timeline open")

        template_name = payload.get("templateName", "material-template")
        segments = payload.get("segments", [])
        overwrite_existing = payload.get("overwriteExisting", True)
        if not segments:
            raise RuntimeError("No plan segments provided")

        timeline_info = get_current_timeline_info_dict()
        start_frame = int(timeline_info["startFrame"])
        total_frames = int(timeline_info["totalFrames"])
        if total_frames <= 0:
            raise RuntimeError("Timeline duration is zero")

        plan_prefix = f"{marker_prefix}{template_name}:"

        deleted = 0
        if overwrite_existing:
            deleted = delete_material_plan_markers(timeline, marker_prefix)

        durations = allocate_segment_frames(segments, total_frames)
        current_frame = start_frame
        created = 0

        for index, segment in enumerate(segments):
            duration = int(durations[index])
            name = str(segment.get("name", f"Segment {index + 1}"))
            segment_id = str(segment.get("id", f"segment-{index + 1}"))
            marker_color = str(segment.get("color", "Blue"))
            custom_data = f"{plan_prefix}{segment_id}"

            success = timeline.AddMarker(
                int(current_frame),
                marker_color,
                name,
                name,
                int(duration),
                custom_data,
            )
            if not success:
                raise RuntimeError(f"Failed to add marker for '{name}' at frame {current_frame}")

            created += 1
            current_frame += duration

        print(json.dumps({
            "success": True,
            "created": created,
            "deleted": deleted,
            "timelineName": timeline.GetName(),
        }))
    except Exception as e:
        log(f"ERROR apply_material_plan_markers: {e}")
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)


def main():
    log(f"main() called with args: {sys.argv}")

    command = sys.argv[1] if len(sys.argv) > 1 else "--create-bins"

    if command == "--check-status":
        check_status()
        return

    if command == "--get-current-timeline-info":
        get_current_timeline_info()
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

    if command == "--create-bins":
        if not bins:
            log("ERROR: No bins to create")
            print("ERROR: No bins to create", file=sys.stderr)
            sys.exit(1)
        apply_template(template_name, bins)
        return

    if command == "--create-material-bins":
        create_material_bins(data)
        return

    if command == "--apply-material-plan-markers":
        apply_material_plan_markers(data)
        return

    print(f"ERROR: Unknown command {command}", file=sys.stderr)
    sys.exit(1)


if __name__ == "__main__":
    main()
