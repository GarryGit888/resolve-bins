<div align="center">

# Resolve Bins

**Create a consistent post-production folder convention, then build the matching DaVinci Resolve Media Pool Bin structure.**

**English** | [简体中文](README.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-3d2af5?style=flat-square)](LICENSE)
![Desktop](https://img.shields.io/badge/Desktop-Electron-1f2937?style=flat-square)
![DaVinci Resolve](https://img.shields.io/badge/DaVinci_Resolve-Media_Pool_Bins-6d28d9?style=flat-square)

[Overview](#overview) · [Features](#features) · [Workflow](#workflow) · [Development](#development--build)

</div>

![Resolve Bins overview](assets/screenshots/resolve-bins-overview.png)

## Overview

Resolve Bins is a local project-template tool for editors, colorists, post-production teams, and content creators. It turns a project's folder convention and DaVinci Resolve Media Pool Bin hierarchy into reusable templates, so every project begins organized, consistent, and ready to hand off.

| Template Workspace | Local Project Folders | Resolve Integration |
| --- | --- | --- |
| Build and maintain Bin templates at any depth | Generate a complete project-folder structure in one action | Apply templates to the current project's Media Pool |

## Features

| Capability | What it does |
| --- | --- |
| Bin templates | Create, edit, and reuse unlimited nested Bin trees; set colors, rename, delete, expand/collapse, and navigate by keyboard. |
| Project folders | Generate matching local project folders or read an existing directory into a Bin template. |
| Media planning | Create media-planning Bins and add timeline range markers. |
| Configuration | Import, export, and back up template configurations for reuse and migration. |

## Workflow

**01. Define the structure**  Create or choose a Bin structure on the **Templates** page.

**02. Create project folders**  Generate the matching local folder structure on the **Projects** page.

**03. Connect Resolve**  Open DaVinci Resolve and confirm the connection status in Resolve Bins.

**04. Apply the template**  Select **Apply to DaVinci Resolve** to create the structure in the current project's Media Pool.

> DaVinci Resolve integration requires DaVinci Resolve and Python 3 on the local machine. The application communicates with the active Resolve instance through its scripting API.

## Development & Build

```bash
npm install
npm run dev
```

```bash
npm run build
```

## Documentation & Open Source

- [Shortcuts and interactions](SHORTCUTS_AND_INTERACTIONS.md)
- [MIT License](LICENSE)
- [GitHub](https://github.com/GarryGit888/resolve-bins) · [Gitee](https://gitee.com/kaiyuwuu/resolve-bins)

This project is available under the MIT License. Use it, adapt it, and contribute improvements.
