# Resolve Bins

**English** | [简体中文](README.md)

> A local project-folder template builder that also connects to DaVinci Resolve to create Media Pool Bin structures quickly.

![Resolve Bins overview](assets/screenshots/resolve-bins-overview.png)

## Overview

Resolve Bins turns consistent project-directory conventions and DaVinci Resolve Media Pool Bin structures into reusable templates. It helps editors, colorists, post-production teams, and content creators start every project with a consistent file and media organization system.

## Features

- Create, edit, and reuse unlimited nested Bin tree templates
- Generate a complete local project-folder structure in one action
- Read an existing local folder structure and turn it into a Bin template
- Connect to DaVinci Resolve and apply templates to the current project's Media Pool
- Create media-planning Bins and add timeline range markers
- Set Bin colors; rename, delete, expand/collapse, and navigate with the keyboard
- Import, export, and back up template configurations

## Workflow

1. Create or choose a Bin structure on the **Templates** page.
2. Create the matching local project folders on the **Projects** page.
3. Open DaVinci Resolve and confirm the connection status in Resolve Bins.
4. Select **Apply to DaVinci Resolve** to create the structure in the current project's Media Pool.

> DaVinci Resolve integration requires DaVinci Resolve and Python 3 on the local machine. The application communicates with the active Resolve instance through its scripting API.

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Documentation

- [Shortcuts and interactions](SHORTCUTS_AND_INTERACTIONS.md)
- [MIT License](LICENSE)

## Open Source

This project is available under the MIT License. Use it, adapt it, and contribute improvements.
