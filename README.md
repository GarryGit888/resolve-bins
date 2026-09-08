<div align="center">

# Resolve Bins

**为影视后期项目建立统一目录规范，并快速生成 DaVinci Resolve Media Pool Bin 结构。**

[English](README.en.md) | **简体中文**

[![License: MIT](https://img.shields.io/badge/License-MIT-3d2af5?style=flat-square)](LICENSE)
![Desktop](https://img.shields.io/badge/Desktop-Electron-1f2937?style=flat-square)
![DaVinci Resolve](https://img.shields.io/badge/DaVinci_Resolve-Media_Pool_Bins-6d28d9?style=flat-square)

[产品概述](#产品概述) · [核心功能](#核心功能) · [使用流程](#使用流程) · [开发与构建](#开发与构建)

</div>

![Resolve Bins 主界面](assets/screenshots/resolve-bins-overview.png)

## 产品概述

Resolve Bins 是一个面向剪辑、调色、后期制作和内容团队的本地项目模板工具。它将项目文件夹规范与 DaVinci Resolve 的 Media Pool Bin 结构沉淀为可复用模板，让每个新项目从第一步起就保持一致、清晰、可交接。

| 模板工作台 | 本地项目目录 | Resolve 集成 |
| --- | --- | --- |
| 建立并维护任意层级的 Bin 模板 | 一键生成完整的项目文件夹结构 | 将模板应用到当前项目的 Media Pool |

## 核心功能

| 能力 | 说明 |
| --- | --- |
| Bin 模板 | 创建、编辑和复用无限层级的 Bin 树；支持颜色、重命名、删除、展开/折叠与键盘导航。 |
| 项目目录 | 将模板直接创建为本地项目文件夹，也可读取现有目录并转换为 Bin 模板。 |
| 素材规划 | 根据素材规划创建素材 Bin，并支持添加时间线区间标记。 |
| 配置管理 | 导入、导出和备份模板配置，便于团队复用与迁移。 |

## 使用流程

**01. 定义规范**  在“模板”页建立或选择一套 Bin 结构。

**02. 创建目录**  在“项目”页将同一套规范创建为本地项目文件夹。

**03. 连接 Resolve**  打开 DaVinci Resolve，在 Resolve Bins 中确认连接状态。

**04. 应用到项目**  点击“应用到 DaVinci Resolve”，将结构创建到当前项目的 Media Pool。

> 使用 Resolve 集成功能前，请确保本机已安装 DaVinci Resolve 和 Python 3。应用通过 Resolve 脚本接口与当前打开的 Resolve 实例通信。

## 开发与构建

```bash
npm install
npm run dev
```

```bash
npm run build
```

## 文档与开源

- [快捷键与交互](SHORTCUTS_AND_INTERACTIONS.md)
- [MIT License](LICENSE)
- [GitHub](https://github.com/GarryGit888/resolve-bins) · [Gitee](https://gitee.com/kaiyuwuu/resolve-bins)

本项目采用 MIT License，欢迎使用、二次开发和贡献改进。
