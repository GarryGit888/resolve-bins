# Resolve Bins

[English](README.en.md) | **简体中文**

> 本地项目文件夹模板创建工具，同时支持连接 DaVinci Resolve，在 Media Pool 中快速创建素材 Bin 结构。

![Resolve Bins 主界面](assets/screenshots/resolve-bins-overview.png)

## 概述

Resolve Bins 用于把稳定的项目目录规范和 DaVinci Resolve 的 Media Pool Bin 结构沉淀为可复用模板。它适合剪辑、调色、后期制作和内容团队在新项目开始时快速建立一致的文件夹与素材管理结构。

## 功能

- 管理、复用和编辑无限层级的 Bin 树模板
- 一键在本地磁盘创建完整项目文件夹结构
- 读取已有本地文件夹结构并转换为 Bin 模板
- 连接 DaVinci Resolve，并将模板应用到当前项目的 Media Pool
- 根据素材规划创建素材 Bin，并支持时间线区间标记
- 为 Bin 设置颜色，支持重命名、删除、展开/折叠和键盘导航
- 导入、导出和备份模板配置

## 使用方式

1. 在“模板”页建立或选择一套 Bin 结构。
2. 在“项目”页将同一套规范创建为本地项目文件夹。
3. 打开 DaVinci Resolve 后，在 Resolve Bins 中确认连接状态。
4. 点击“应用到 DaVinci Resolve”，将模板创建到当前项目的 Media Pool。

> 使用 Resolve 集成功能需要本机已安装 DaVinci Resolve 和 Python 3。应用会通过 Resolve 的脚本接口与当前打开的 Resolve 实例通信。

## 开发

```bash
npm install
npm run dev
```

## 构建

```bash
npm run build
```

## 文档

- [快捷键与交互](SHORTCUTS_AND_INTERACTIONS.md)
- [MIT License](LICENSE)

## 开源

本项目采用 MIT License，欢迎使用、二次开发和贡献改进。
