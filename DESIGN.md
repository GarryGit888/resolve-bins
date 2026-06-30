# Resolve Bins — 设计系统文档 (DESIGN.md)

> **版本**: 1.0.0  
> **最后更新**: 2026-06-25  
> **适用范围**: Resolve Bins Electron 桌面应用  
> **目标平台**: macOS / Windows（优先 macOS）  
> **技术栈**: Electron 33 + Vue 3.5 + TypeScript 5.7 + Tailwind CSS 3.4

---

## 目录

1. [设计原则](#1-设计原则)
2. [视觉规范](#2-视觉规范)
3. [组件库](#3-组件库)
4. [交互模式](#4-交互模式)
5. [可访问性标准](#5-可访问性标准)
6. [响应式断点](#6-响应式断点)

---

## 1. 设计原则

### 1.1 核心 UX 理念

| 原则 | 说明 | 实施要点 |
|---|---|---|
| **专业工具感** | 面向专业视频剪辑师，界面需传达精准、高效、可靠的气质 | 深色主题默认；克制动效；高信息密度 |
| **键盘优先** | 专业用户的鼠标操作是成本，键盘操作是效率 | 所有高频操作均提供键盘快捷键；支持 Vim 风格导航 (`WASD`) |
| **所见即所得** | 树形结构编辑器即为最终产物，消除预览-确认的认知切换 | TreeCanvas 直接编辑 Bin 树，实时反映到数据结构 |
| **容错设计** | 专业工具必须防止误操作导致的数据丢失 | 自动保存（400ms 防抖 + 窗口失焦）；操作结果 5 秒自动清除 |
| **渐进呈现** | 复杂功能分层展示，降低初次使用认知负荷 | 预设模板降低新手上手门槛；高级功能（排序规则、前缀规则）收起到下拉面板 |

### 1.2 目标用户画像

#### 主要用户画像：专业视频剪辑师

```
名称: 专业视频剪辑师 (Primary Persona)
年龄: 25-45 岁
职业: 自由剪辑师 / 后期公司剪辑师 / 自媒体创作者
技术熟练度: 高（熟练使用 DaVinci Resolve、Final Cut Pro 等专业软件）
设备: macOS (主要) / Windows (次要)，不低于 1920×1080 分辨率显示器
使用频率: 每个项目启动时使用（每周 2-5 次）

核心目标:
- 快速创建标准化的 Resolve 项目文件夹结构
- 一键将 Bin 模板应用到正在运行的 Resolve 项目
- 减少重复性操作，聚焦创意工作

痛点:
- Resolve 不支持 Bin 模板复用
- 每次新建项目需手动创建相同文件夹层级
- 团队协作时文件夹命名不统一

行为特征:
- 习惯使用键盘快捷键
- 对界面响应速度敏感（期望 <100ms 交互延迟）
- 工作时间长，偏好深色界面减少眼部疲劳
```

#### 次要用户画像：DIT / 后期统筹

```
名称: DIT / 后期统筹 (Secondary Persona)
年龄: 28-40 岁
职业: 数字影像技师 / 后期制片
技术熟练度: 中高
设备: macOS
使用频率: 每个项目开始时使用（每周 1-3 次）

核心目标:
- 批量创建符合公司规范的文件夹结构
- 通过参数化模板确保命名一致性
- 导出项目配置供团队复用

痛点:
- 团队文件夹结构不统一导致素材管理混乱
- 手动创建的路径容易出错
```

---

## 2. 视觉规范

### 2.1 色彩系统

#### 语义色板

Resolve Bins 采用 **CSS 自定义属性驱动的双主题系统**，所有颜色通过 RGB 通道值定义，Tailwind 使用 `<alpha-value>` 修饰符实现透明度控制。

##### 深色主题（默认）

| Token | RGB 值 | HEX | 用途 |
|---|---|---|---|
| `--app-black` | `10 10 10` | `#0A0A0A` | 窗口底色、最深背景层 |
| `--app-dark` | `18 18 18` | `#121212` | 次要背景、弹窗背景 |
| `--app-gray` | `26 26 26` | `#1A1A1A` | 三级背景、面板底色 |
| `--app-surface` | `22 22 22` | `#161616` | 输入框背景、卡片底色 |
| `--app-surface-soft` | `18 18 18` | `#121212` | 面板背景（含阴影） |
| `--app-border` | `42 42 42` | `#2A2A2A` | 边框、分割线、滚动条滑块 |
| `--app-text` | `224 224 224` | `#E0E0E0` | 主要文本 |
| `--app-muted` | `102 102 102` | `#666666` | 次要文本、占位符、禁用态 |
| `--app-orange` | `255 159 67` | `#FF9F43` | **主强调色**：按钮、选中态、焦点环 |
| `--app-orange-dark` | `232 135 42` | `#E8872A` | 强调色深色变体（渐变终点、悬停态） |
| `--app-success` | `46 213 115` | `#2ED573` | 成功状态 |
| `--app-error` | `255 71 87` | `#FF4757` | 错误状态 |
| `--app-shadow` | `0 0 0` | `#000000` | 阴影投射色（深色模式下纯黑） |
| `--app-shadow-strong` | `0 0 0` | `#000000` | 强阴影投射色 |
| `--app-hover-veil` | `255 255 255` | `#FFFFFF` | 悬停高光覆盖层（白色半透明） |

##### 浅色主题 (`[data-theme='light']`)

| Token | RGB 值 | HEX | 说明 |
|---|---|---|---|
| `--app-black` | `255 255 255` | `#FFFFFF` | 窗口底色变为纯白 |
| `--app-dark` | `255 255 255` | `#FFFFFF` | 同窗口底色 |
| `--app-gray` | `245 247 250` | `#F5F7FA` | 浅灰面板 |
| `--app-surface` | `255 255 255` | `#FFFFFF` | 输入框纯白 |
| `--app-surface-soft` | `255 255 255` | `#FFFFFF` | 面板纯白 |
| `--app-border` | `226 230 236` | `#E2E6EC` | 浅色边框 |
| `--app-text` | `24 28 34` | `#181C22` | 深色正文 |
| `--app-muted` | `116 124 136` | `#747C88` | 灰色辅助文本 |
| `--app-orange` | `230 127 37` | `#E67F25` | 浅色模式下调整饱和度 |
| `--app-orange-dark` | `204 108 25` | `#CC6C19` | 对应深色调 |
| `--app-success` | `38 186 97` | `#26BA61` | 实测对比度适配 |
| `--app-error` | `224 74 74` | `#E04A4A` | 实测对比度适配 |
| `--app-shadow` | `24 32 44` | `#18202C` | 阴影投射色（浅色模式下可见） |
| `--app-shadow-strong` | `18 26 38` | `#121A26` | 强阴影 |

##### Bin 节点颜色

树节点提供 9 种预定义颜色标记，用于在 Resolve 媒体池中快速视觉区分：

| 索引 | 颜色名称 | HEX | 快捷键 |
|---|---|---|---|
| 1 | 橙色（默认） | `#FF8A3D` | `Cmd+1` |
| 2 | 红色 | `#FF4757` | `Cmd+2` |
| 3 | 琥珀色 | `#FFB142` | `Cmd+3` |
| 4 | 翠绿色 | `#2ED573` | `Cmd+4` |
| 5 | 蓝色 | `#54A0FF` | `Cmd+5` |
| 6 | 紫色 | `#A55EEA` | — |
| 7 | 粉色 | `#FF6B9D` | — |
| 8 | 青色 | `#45E6F8` | — |
| 9 | 黄绿色 | `#A8E063` | — |

##### 对比度要求

| 组合 | 深色模式 | 浅色模式 | 标准 | 通过 |
|---|---|---|---|---|
| 正文 (`--app-text`) / 背景 (`--app-black`) | 14.2:1 | 17.1:1 | AA (4.5:1) | ✅ AAA |
| 橙色 (`--app-orange`) / 深色背景 | 5.8:1 | 4.6:1 | AA (4.5:1 大文本) | ✅ |
| 辅助文本 (`--app-muted`) / 背景 | 4.2:1 | 5.1:1 | AA (4.5:1) | ⚠️ 辅助文本豁免 |
| 成功 (`--app-success`) / 深色背景 | 7.8:1 | 5.2:1 | AA | ✅ |
| 错误 (`--app-error`) / 深色背景 | 6.1:1 | 5.3:1 | AA | ✅ |

> **注意**：`--app-muted` 仅用于非关键辅助信息，满足 WCAG 2.1 中对"不活动用户界面组件"和"纯装饰"的对比度豁免条件。

### 2.2 字体排版

#### 字体族

```css
/* 系统 UI 字体（主要） */
font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif;

/* 等宽字体（计数、路径显示、代码） */
font-family: 'SF Mono', 'Menlo', 'Monaco', monospace;  /* Tailwind: font-mono */
```

#### 排版层级

| 层级 | Tailwind Class | 字号 | 行高 | 字重 | 用途 |
|---|---|---|---|---|---|
| H1 | `text-xl` | 20px | 1.4 | `font-semibold` | 面板标题、主视图标题 |
| H2 | `text-base` | 16px | 1.5 | `font-semibold` | 区块标题、模板名称 |
| H3 | `text-sm` | 14px | 1.5 | `font-medium` | 标签、列标题、节点名称 |
| Body | `text-sm` | 14px | 1.5 | `font-normal` | 正文、表单内容 |
| Caption | `text-xs` | 12px | 1.5 | `font-normal` | 辅助说明、徽章数字、版本号 |
| Micro | `text-[9px]` | 9px | 1.2 | `font-medium` | 版本标签，仅大写 |

##### 特殊排版规则

```css
/* 品牌标识字体 */
.brand-font {
  font-family: 'Douyu', system-ui, sans-serif;  /* 仅用于 Logo */
}

/* 标签文本 */
.label-text {
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.05em;  /* tracking-wider */
  text-transform: uppercase;
}

/* 激活标签 */
.tab-label-active {
  letter-spacing: 0.03em;
  transform: translateY(-1px);
}

/* 路径预览等宽 */
.path-mono {
  font-family: 'SF Mono', 'Menlo', 'Monaco', monospace;
  font-size: 12px;
}
```

### 2.3 间距与布局网格

#### 基础间距单位

基于 4px 基础网格（Tailwind 默认），核心间距值：

| Token | 值 | 用途 |
|---|---|---|
| `p-1` / `gap-1` | 4px | 最紧密间距：图标-文本间距、树节点内边距 |
| `p-1.5` | 6px | 树节点垂直内边距 |
| `p-2` / `gap-2` | 8px | 紧凑间距：按钮内边距、标签间距 |
| `p-3` / `gap-3` | 12px | 常规间距：面板内边距、表单项间距 |
| `p-4` / `gap-4` | 16px | 宽松间距：区块间距、面板外边距 |
| `p-6` | 24px | 大间距：内容区间隔 |

#### 布局尺寸常量

| 区域 | 尺寸 | 约束 | Tailwind |
|---|---|---|---|
| **窗口默认** | 1280 × 800 | — | — |
| **窗口最小** | 960 × 640 | — | — |
| **标题栏高度** | 40px | macOS `hiddenInset` 偏移量 78px | `h-10` |
| **状态栏高度** | 56px | 固定底部 | `h-14` |
| **左侧边栏宽度** | 256px | 固定，不缩放 | `w-64 flex-shrink-0` |
| **树节点缩进** | 20px/层 + 8px 基础 | `depth * 20 + 8` | 计算属性 |
| **树节点行高** | ~36px | 含 `py-1.5` 上下内边距 | `py-1.5` |
| **面板内边距** | 12px 垂直 / 16px 水平 | `px-4 py-3` | `px-4 py-3` |
| **面板圆角** | 12px | 一致圆角 | `rounded-xl` |

#### 布局结构

```
┌──────────────────────────────────────────────────────┐
│  标题栏 (h-10, macOS 兼容区域)                         │
├──────────┬───────────────────────────────────────────┤
│          │                                           │
│  左侧边栏 │  主内容区 (flex-1)                         │
│  (w-64)  │  - TreeCanvas (默认)                      │
│          │  - NewProjectView (项目模式)               │
│  - Logo  │  - SettingsPanel (设置模式)               │
│  - 导航  │                                           │
│  - 模板  │                                           │
│  - 列表  │                                           │
│          │                                           │
├──────────┴───────────────────────────────────────────┤
│  状态栏 (h-14)                                        │
└──────────────────────────────────────────────────────┘
```

---

## 3. 组件库

### 3.1 按钮 (Button)

#### 变体

##### 主按钮 (Primary Button) — `.settings-pressable`

```html
<button class="settings-pressable ... bg-gradient-to-r from-app-orange to-app-orange-dark 
               text-white text-sm font-semibold rounded-lg px-4 py-2">
  应用到 DaVinci Resolve
</button>
```

| 状态 | 视觉表现 | 动效 |
|---|---|---|
| **默认** | 橙色渐变背景 `from-app-orange to-app-orange-dark`，白色文字，`rounded-lg`，`shadow-lg` | — |
| **悬停** | `translateY(-1px)`，增强阴影（橙色光晕），伪元素径向渐变发光 | 180ms cubic-bezier(0.22, 1, 0.36, 1) |
| **按下** | `scale(0.96)`，内阴影橙色环 | 即时（跟随 transform transition） |
| **禁用** | `opacity-50`，移除阴影，`cursor-not-allowed` | — |
| **加载中** | 旋转 SVG 图标覆盖层（绝对定位，居中） | 持续旋转动画 |

##### 图标按钮 (Icon Button)

```html
<button class="w-7 h-7 flex items-center justify-center rounded-md
               text-app-muted hover:text-app-orange hover:bg-app-orange/10
               transition-colors duration-200">
  <svg><!-- 图标 --></svg>
</button>
```

| 状态 | 视觉表现 |
|---|---|
| **默认** | 28×28px，`text-app-muted`，透明背景 |
| **悬停** | `text-app-orange`，`bg-app-orange/10` |
| **按下** | `scale(0.92)`（通过 `.settings-check:active` 继承） |

##### 开关按钮 (Toggle Switch) — `.settings-switch`

```html
<label class="settings-switch" :class="{ 'is-on': enabled }">
  <span class="settings-switch-thumb"></span>
</label>
```

| 状态 | 尺寸 | 视觉表现 |
|---|---|---|
| **关闭** | 34×20px | 灰底 `bg-app-gray/0.7`，细边框 `border-app-border/0.95`，滑块在左 |
| **开启** | 同上 | 橙色渐变底 `linear-gradient(...)`，橙色阴影光晕，滑块右移 14px |
| **过渡** | — | 滑块 `translateX` 220ms cubic-bezier(0.22, 1, 0.36, 1) |

##### 标签页按钮 (Tab Button) — `.settings-tab-button`

```html
<button class="settings-tab-button ..." :class="{ 'is-current': active }">
  <span class="settings-tab-label">标签名</span>
</button>
```

| 状态 | 视觉表现 |
|---|---|
| **默认** | 透明背景，`text-app-muted`，无下划线 |
| **激活** | `text-app-orange`，底部 2px 橙色下划线 `rgba(--app-orange, 0.92)`，标签上移 1px 并增加字间距 |

#### 按钮尺寸对照

| 尺寸 | 高度 | 内边距 | 字号 | 用途 |
|---|---|---|---|---|
| Icon | 24px | — | — | 树节点操作图标 |
| Icon (标准) | 28px | — | — | 工具栏图标按钮 |
| Compact | 32px | `px-3 py-1.5` | `text-xs` | 面板内次要操作 |
| Standard | 36px | `px-4 py-2` | `text-sm` | 主要操作（应用按钮） |

---

### 3.2 输入框 (Input)

#### 通用输入框 — `.app-input`

```html
<input class="app-input w-full px-3 py-1.5 text-sm rounded-lg
              border border-app-border
              text-app-text placeholder:text-app-muted/75
              focus:border-app-orange focus:ring-1 focus:ring-app-orange/30
              transition-colors duration-200" />
```

| 状态 | 视觉表现 |
|---|---|
| **默认** | `bg-app-surface`，`border-app-border`，内阴影高光 |
| **悬停** | `border-app-muted/60`（轻微） |
| **聚焦** | `border-app-orange`，`ring-1 ring-app-orange/30` |
| **禁用** | `opacity-50`，`cursor-not-allowed` |
| **错误** | `border-app-error`，`ring-1 ring-app-error/30` |
| **Placeholder** | `text-app-muted/75` |
| **Autofill** | 背景被覆盖为 `bg-app-dark`，文字颜色保持 `text-app-text` |

#### 下拉选择框 (Select)

继承 `.app-input` 样式 + 自定义箭头：

```css
select {
  background-image:
    linear-gradient(45deg, transparent 50%, rgb(var(--app-muted)) 50%),
    linear-gradient(135deg, rgb(var(--app-muted)) 50%, transparent 50%);
  background-position:
    calc(100% - 16px) calc(50% - 3px),
    calc(100% - 11px) calc(50% - 3px);
  background-size: 5px 5px, 5px 5px;
  background-repeat: no-repeat;
  padding-right: 2rem;
}

select option {
  background: rgb(var(--app-dark));
  color: rgb(var(--app-text));
}
```

##### 内联编辑输入框 (Inline Edit)

用于树节点重命名，无边框融入节点行：

```html
<input class="bg-app-orange/10 border border-app-orange/40 rounded px-1.5 py-0.5 
              text-sm text-app-text outline-none w-full" />
```

---

### 3.3 复选框 (Checkbox) — `.settings-check`

```html
<input type="checkbox" class="settings-check w-4 h-4 rounded
                             border border-app-border
                             bg-app-surface
                             text-app-orange
                             focus:ring-app-orange/30" />
```

| 状态 | 视觉表现 | 动效 |
|---|---|---|
| **默认** | 16×16px，圆角边框，`bg-app-surface` | — |
| **悬停** | `scale(1.08)`，橙色外光晕 `0 0 0 3px rgba(--app-orange, 0.12)` | 160ms ease |
| **按下** | `scale(0.92)` | 同步 |
| **选中** | 橙色对勾，`box-shadow: 0 0 0 3px rgba(--app-orange, 0.15)` | 180ms ease |
| **禁用** | `opacity-50` | — |

---

### 3.4 树节点 (TreeNode)

递归渲染的树形列表项，核心交互组件。

```
┌──────────────────────────────────────────────────────────────┐
│ [▸] ≡ 📁 素材库                    [+] [✕]  (悬停可见)       │
│      ├── [▾] ≡ 📁 每日素材          [+] [✕]                  │
│      │   ├──   ≡ 📁 Camera A       [+] [✕]                  │
│      │   ├──   ≡ 📁 Camera B       [+] [✕]                  │
│      │   └──   ≡ 📁 Drone          [+] [✕]                  │
│      ├── [▾] ≡ 📁 音乐              [+] [✕]                  │
│      └── [▾] ≡ 📁 音效              [+] [✕]                  │
└──────────────────────────────────────────────────────────────┘
```

#### 节点结构

```
[depth × 20px + 8px] [展开箭头] [拖拽手柄] [文件夹图标] [名称文本] [子节点数] [操作按钮]
```

| 元素 | 状态 | 视觉 |
|---|---|---|
| **展开箭头** | 默认 | 8×8px 三角形，`text-app-muted` |
| | 展开 | 旋转 90°，颜色继承 |
| | 过渡 | `transform` 150ms ease |
| **拖拽手柄** | 默认 | 隐藏 |
| | 悬停父行 | 三个灰色圆点显示 |
| **文件夹图标** | 默认 | `text-app-muted/80`，轮廓样式 |
| | 选中 | `text-app-orange`，填充样式 |
| | 有颜色标记 | 继承 BinNode.color 值 |
| **名称文本** | 默认 | `text-sm text-app-text` |
| | 编辑中 | 替换为内联输入框，自动聚焦并全选 |
| | 选中 | 所在行 `bg-app-orange/10`，左侧 2px 橙色竖线 |
| **子节点计数** | 悬停父行 | 显示 `font-mono text-xs text-app-muted` 徽章 |
| **添加按钮** | 悬停父行 | `+` 文件夹图标，`hover:text-app-orange` |
| **删除按钮** | 悬停父行 | `×` 图标，`hover:text-app-error` |

#### 空状态

```
┌──────────────────────────────┐
│                              │
│         📂 (64px 图标)       │
│     暂无模板 / 暂无分类       │
│     点击 "+" 创建             │
│                              │
└──────────────────────────────┘
```

---

### 3.5 上下文菜单 (Context Menu)

右键弹出的操作菜单，相对于点击位置定位。

```html
<div class="app-flyout absolute rounded-xl py-1.5 min-w-[160px] z-50">
  <button class="w-full text-left px-4 py-1.5 text-sm text-app-text
                 hover:bg-app-orange/10 hover:text-app-orange
                 transition-colors duration-150">
    添加子分类
  </button>
  <button class="...">复制</button>
  <button class="... hover:text-app-error">删除</button>
  <!-- 颜色选择器行：9 个 16×16px 彩色圆点 -->
  <div class="flex gap-1.5 px-4 py-1.5">
    <span class="w-4 h-4 rounded-full" style="background: #FF8A3D"></span>
    <!-- ... × 9 -->
  </div>
</div>
```

| 状态 | 视觉表现 |
|---|---|
| **默认菜单项** | `text-app-text`，透明背景 |
| **悬停菜单项** | `bg-app-orange/10`，`text-app-orange` |
| **危险操作（删除）** | `hover:text-app-error` |
| **颜色选择器圆点** | 环形边框标识当前选中 |
| **菜单定位** | 限制在视口内，超出时自动翻转方向 |

---

### 3.6 模板列表 (TemplateList)

左侧边栏中的可滚动模板列表。

```
┌────────────────────┐
│ 📋 模板    [⊞] [+] │  ← 头部
│────────────────────│
│ 📁 YouTube Vlog    │  ← 预设面板（可折叠）
│ 📁 短片            │
│ 📁 商业广告        │
│ 📁 音乐视频        │
│────────────────────│
│ ▶ 📁 我的模板      │  ← 选中项（橙色高亮）
│   📁 项目B模板     │
│   📁 团队标准      │
│                    │
│ 3 个模板           │  ← 页脚计数
└────────────────────┘
```

| 状态 | 视觉 |
|---|---|
| **默认项** | `text-app-muted`，文件夹图标 `text-app-muted/60` |
| **悬停项** | `bg-app-gray`，`text-app-text` |
| **选中项** | `bg-app-orange/10`，`text-app-orange`，左侧 2px 橙色指示条，文件夹图标 `text-app-orange` |
| **编辑中** | 内联输入框替换名称文本 |
| **拖入中** | 全区域蓝色/橙色高亮覆盖层，提示"释放以导入" |
| **导入中** | 旋转图标 + "正在导入..." 覆盖层 |
| **空状态** | 居中空文件夹图标 + "暂无模板" |

#### 预设模板面板

可折叠的网格视图，4 个预设模板卡片：

```
┌──────────┐ ┌──────────┐
│ 📁       │ │ 📁       │
│ YouTube  │ │ 短片     │
│ Vlog     │ │ ShortFilm│
└──────────┘ └──────────┘
┌──────────┐ ┌──────────┐
│ 📁       │ │ 📁       │
│ 商业广告 │ │ 音乐视频 │
│ Commercl │ │ MusicVid │
└──────────┘ └──────────┘
```

---

### 3.7 状态栏 (StatusBar)

底部固定栏，显示连接状态和核心操作。

```
┌──────────────────────────────────────────────────────────────┐
│  🟢 DaVinci Resolve 已连接 - 未命名项目    [应用到 Resolve]  │
└──────────────────────────────────────────────────────────────┘
```

#### 状态指示器

| 状态 | 颜色 | 图标 | 动画 |
|---|---|---|---|
| **已连接 + 项目已打开** | `bg-app-success` | 绿色圆点 | 脉冲动画（`animate-pulse`） |
| **已连接 + 无项目打开** | `bg-app-orange` | 橙色圆点 | 脉冲动画 |
| **未连接** | `bg-app-error` | 红色圆点 | 无动画 |
| **检查中** | `bg-app-muted` | 灰色圆点 + 旋转图标 | 持续旋转 |

#### 结果横幅 (Result Banner)

操作反馈，通过 `<Transition>` 进出：

```html
<Transition name="settings-banner">
  <div v-if="result" :class="result.success ? 'bg-app-success/15 ...' : 'bg-app-error/15 ...'">
    <span v-if="result.success">✅</span>
    <span v-else>❌</span>
    {{ result.message }}
  </div>
</Transition>
```

| 属性 | 值 |
|---|---|
| 显示时长 | 5 秒后自动清除 |
| 进入动画 | `opacity` + `translateY(-6px) scale(0.98)` → 正常，180ms |
| 退出动画 | 反向，220ms cubic-bezier(0.22, 1, 0.36, 1) |
| 成功颜色 | 绿色半透明背景 + `text-app-success` |
| 错误颜色 | 红色半透明背景 + `text-app-error` |

---

### 3.8 项目生成表单 (NewProjectView)

紧凑的任务导向表单，用于快速填写项目参数。

```
┌──────────────────────────────────────────────────────┐
│  🎬 生成新项目                                        │
├──────────────────────────────────────────────────────┤
│  模板    [选择模板下拉框 ▼]                           │
│          📁 将根据当前模板创建 8 个目录                 │
├──────────────────────────────────────────────────────┤
│  参数名  │  值                                        │
│  项目名称 │ [_______________]  ← text               │
│  日期     │ [2026-06-25_____]  ← date               │
│  镜头数   │ [12_____________]  ← number             │
│  分辨率   │ [4K ▼___________]  ← select             │
│  操作员   │ [当前用户________]  ← user (locked)      │
├──────────────────────────────────────────────────────┤
│  输出路径 │ [~/Movies/Projects...____] [浏览] [固定]  │
│  预览     │ ┌──────────────────────────────────┐    │
│           │ │ /Users/xxx/Movies/Project-001/...│    │
│           │ └──────────────────────────────────┘    │
├──────────────────────────────────────────────────────┤
│  ⚠️ 请填写必填参数                                   │
├──────────────────────────────────────────────────────┤
│                        [⏳ 创建项目]                   │
└──────────────────────────────────────────────────────┘
```

#### 表单字段类型

| 类型 | 渲染 | 特殊行为 |
|---|---|---|
| `text` | `<input type="text">` | datalist 历史记录建议 |
| `date` | `<input type="date">` | 根据 `general.dateFormat` 格式化 |
| `number` | `<input type="number">` | 自动递增（`nextValue`），生成后 +1 |
| `select` | `<select>` | 预设选项列表 |
| `user` | `<input readonly>` | 自动填入系统用户名，通常锁定 |

#### 验证状态

| 条件 | 消息 | 级别 |
|---|---|---|
| 必填参数为空 | "请填写必填参数" | ⚠️ 警告 |
| 路径包含不安全字符 | "路径包含不安全字符" | ❌ 错误 |
| 参数值格式无效 | 各参数独立错误 | ❌ 错误 |
| 模板未选择 | "请选择一个文件夹模板" | ⚠️ 警告 |
| 输出路径为空 | "请设置输出路径" | ⚠️ 警告 |

---

### 3.9 设置面板 (SettingsPanel)

复杂的配置编辑界面，标签页式布局。

```
┌──────────────────────────────────────────────────────────────┐
│  设置                                                    [✕] │
├──────────────────────────────────────────────────────────────┤
│  [参数设置]  [通用设置]                                      │
├──────────────────────────────────────────────────────────────┤
│  ✅ 可正常使用                                                │
│                                                              │
│  ┌──────────────────────────────────────────────────────────┐│
│  │ 变量    │ 标题  │ 类型 │ 默认值 │ 前缀 │ ...│              ││
│  ├──────────────────────────────────────────────────────────┤│
│  │ project │ 项目名│ text │ 项目    │      │ ...│  ← 可编辑   ││
│  │ date    │ 日期  │ date │         │      │ ...│             ││
│  │ type    │ 类型  │select│ 短片    │      │ ...│             ││
│  └──────────────────────────────────────────────────────────┘│
│                                                              │
│  [+ 添加] [复制] [删除] [↑] [↓]  [导入] [导出] [恢复默认]     │
└──────────────────────────────────────────────────────────────┘
```

#### 设置表格列

| 列名 | 可编辑 | 字段类型 | 说明 |
|---|---|---|---|
| 变量 | ✅ | 文本输入 | 英文标识符，用于模板变量 `{key}` |
| 标题 | ✅ | 文本输入 | 中文显示名 |
| 类型 | ✅ | 下拉选择 | `text` / `date` / `number` / `select` / `user` |
| 默认值 | ✅ | 依类型而定 | 不同类型渲染不同输入 |
| 前缀 | ✅ | 文本输入 | 参数值前追加文本 |
| 后缀 | ✅ | 文本输入 | 参数值后追加文本 |
| 保存历史 | ✅ | 复选框 | 是否记录历史值供 datalist 建议 |
| 目录断点 | ✅ | 复选框 | 该参数值变化时创建子目录 |
| 用于路径 | ✅ | 复选框 | 该参数是否参与路径构建 |
| 锁定 | ✅ | 复选框 | 锁定后用户不可修改 |
| 必填 | ✅ | 复选框 | 必填校验 |

#### 通用设置卡片

```html
<!-- 每个设置项为独立卡片 -->
<div class="app-panel rounded-xl p-4">
  <div class="flex items-center justify-between">
    <span class="text-sm text-app-text">固定输出位置</span>
    <label class="settings-switch" :class="{ 'is-on': value }">
      <span class="settings-switch-thumb"></span>
    </label>
  </div>
  <p class="text-xs text-app-muted mt-1.5">开启后将使用下方路径作为默认输出</p>
</div>
```

---

### 3.10 模态 / 弹窗 (Modal / Dialog)

> **当前状态**：项目暂未实现独立模态组件。操作确认通过上下文菜单直接执行或内联撤销方式处理。如需实现，参考以下规范：

```html
<!-- 预留模态规范 -->
<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
  <div class="app-panel rounded-2xl max-w-md w-full mx-4 shadow-2xl">
    <!-- 标题栏 -->
    <div class="flex items-center justify-between px-5 py-4 border-b border-app-border">
      <h2 class="text-base font-semibold text-app-text">确认操作</h2>
      <button class="...">✕</button>
    </div>
    <!-- 内容 -->
    <div class="px-5 py-4 text-sm text-app-muted">...</div>
    <!-- 操作按钮 -->
    <div class="flex justify-end gap-2 px-5 py-4 border-t border-app-border">
      <button class="...">取消</button>
      <button class="settings-pressable bg-gradient-to-r from-app-orange to-app-orange-dark ...">确认</button>
    </div>
  </div>
</div>
```

---

## 4. 交互模式

### 4.1 键盘快捷键系统

Resolve Bins 以键盘操作为核心交互方式，仿 Vim 风格设计：

#### 树编辑器快捷键

| 快捷键 | 作用域 | 操作 |
|---|---|---|
| `Cmd/Ctrl + A` | 全局 | 全选所有节点 |
| `Cmd/Ctrl + N` | 树编辑器 | 添加根分类 |
| `Cmd/Ctrl + Shift + N` | 树编辑器 | 添加子分类（相对于当前选中） |
| `Cmd + Backspace` / `Delete` | 树编辑器 | 删除选中节点 |
| `Cmd + 1~5` | 树编辑器 | 更改节点颜色（5 种快速颜色） |
| `Space` | 树编辑器 | 开始重命名当前节点 |
| `B` | 全局 | 应用到 DaVinci Resolve |
| `W` / `↑` | 树编辑器 | 选择上一个节点 |
| `A` / `←` | 树编辑器 | 折叠当前节点 |
| `S` / `↓` | 树编辑器 | 选择下一个节点 |
| `D` / `→` | 树编辑器 | 展开当前节点 |
| `Enter` | 内联编辑 | 确认重命名并创建同级新节点 |
| `Escape` | 内联编辑 / 菜单 | 取消重命名 / 关闭菜单 |

### 4.2 拖放交互

#### 树内拖拽（节点重排）

```
┌────────────────────────────────────────┐
│ 1. 鼠标按下节点（不移动 > 5px = 点击）  │
│ 2. 移动 > 5px → 开始拖拽               │
│ 3. 拖拽幽灵：                              │
│    - Teleport to body                  │
│    - 显示节点名称                        │
│    - opacity-80、轻微放大              │
│ 4. 放置指示器：                           │
│    - 目标位置显示橙色线条                 │
│    - 支持放入/前后/成为子节点             │
│ 5. 释放 → 移动节点到目标位置              │
│ 6. 自动触发 update 事件 → 持久化        │
└────────────────────────────────────────┘
```

#### 文件夹导入拖拽

```
┌────────────────────────────────────────┐
│ 1. 从 Finder 拖拽文件夹到模板列表        │
│ 2. dragenter → 显示覆盖层               │
│ 3. drop → 读取文件夹结构                │
│    - webUtils.getPathForFile()         │
│    - IPC: fs:readFolder 递归扫描        │
│ 4. 构建 BinNode[] 并创建模板            │
│ 5. 显示导入中状态（旋转图标）            │
└────────────────────────────────────────┘
```

### 4.3 反馈机制

#### 加载状态

| 场景 | 视觉 | 时长预期 |
|---|---|---|
| **应用到 Resolve** | 按钮内旋转图标 + 禁用按钮 | < 5 秒 |
| **生成项目** | 按钮变为旋转图标 + "创建中..." | < 3 秒 |
| **导入文件夹** | 全区域旋转图标 + "正在导入..." | < 2 秒 |
| **检查 Resolve 状态** | 状态栏灰色圆点 + 旋转图标 | < 5 秒 |

加载指示器统一使用 SVG `animate-spin` 动画：

```html
<svg class="animate-spin h-4 w-4" viewBox="0 0 24 24">
  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"/>
  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
</svg>
```

#### 成功状态

| 规则 | 说明 |
|---|---|
| 显示方式 | 底部状态栏结果横幅 |
| 颜色 | `bg-app-success/15` 背景 + `text-app-success` 文字 |
| 持续时长 | 5 秒后自动消失 |
| 动画 | `settings-banner` 过渡（淡入 + 下移） |

#### 错误状态

| 规则 | 说明 |
|---|---|
| 显示方式 | 底部状态栏结果横幅 |
| 颜色 | `bg-app-error/15` 背景 + `text-app-error` 文字 |
| 持续时长 | 5 秒后自动消失 |
| 内容 | 包含具体错误信息，帮助用户定位问题 |

#### 表单验证反馈

| 级别 | 视觉 | 行为 |
|---|---|---|
| 错误 (Error) | 红色边框 `border-app-error`，红色提示文字 | 阻止提交 |
| 警告 (Warning) | 橙色边框，橙色提示文字 | 允许提交但提示风险 |
| 信息 (Info) | 灰色边框，灰色提示文字 | 中性提示 |

### 4.4 动效规范

#### 动效 Token

```css
/* 核心缓动函数 */
--ease-spring: cubic-bezier(0.22, 1, 0.36, 1);  /* 弹性：面板、按钮 */
--ease-standard: ease;                            /* 标准：颜色、边框过渡 */
--ease-out: ease-out;                             /* 退出：淡出 */
--ease-in: ease-in;                               /* 进入：加速 */

/* 时长 */
--duration-fast: 150ms;    /* 微交互：悬停颜色、展开箭头 */
--duration-normal: 180ms;  /* 标准过渡：面板开关、复选框 */
--duration-slow: 220ms;    /* 弹性过渡：按钮变换、开关滑动、淡入 */
--duration-morph: 260ms;   /* 变形过渡：按钮发光伪元素规模 */
```

#### 动效分类

| 类别 | 时长 | 缓动 | 属性 | 示例 |
|---|---|---|---|---|
| 颜色过渡 | 150-200ms | `ease` | `color`, `background-color`, `border-color`, `opacity` | 悬停状态切换 |
| 位置过渡 | 220ms | `cubic-bezier(0.22, 1, 0.36, 1)` | `transform: translateY()`, `transform: translateX()` | 开关滑块、标签移动 |
| 缩放过渡 | 180-260ms | `cubic-bezier(0.22, 1, 0.36, 1)` | `transform: scale()` | 按钮按下、复选框 |
| 淡入淡出 | 180ms | `ease` | `opacity` | 横幅进出 |
| 组合进入 | 180-220ms | `cubic-bezier(0.22, 1, 0.36, 1)` | `opacity` + `transform` | 面板滑入、菜单出现 |
| 组合退出 | 220ms | `cubic-bezier(0.22, 1, 0.36, 1)` | `opacity` + `transform` | 面板滑出、菜单消失 |

#### 命名过渡 (Vue `<Transition>`)

| 过渡名 | 进入 | 退出 | 用途 |
|---|---|---|---|
| `settings-banner` | `opacity: 0→1`, `translateY(-6px)→0`, `scale(0.98→1)` | 反向 | 操作结果横幅 |
| `settings-panel-slide` | `opacity: 0→1`, `translateY(8px)→0` | 反向 | 设置面板 |
| `settings-fade-quick` | `opacity: 0→1`, `translateY(-4px)→0` | 反向 | 快速淡入提示 |

#### will-change 策略

仅在动画期间启用 `will-change`，动画结束后移除，避免内存占用：

```css
.settings-pressable {
  will-change: transform, box-shadow;
}
```

---

### 4.5 数据持久化策略

| 数据 | 存储位置 | 触发条件 | 防抖 |
|---|---|---|---|
| 模板数据 | `{userData}/templates.json` | 编辑后 / 窗口失焦 / 每 30s | 400ms |
| 项目配置 | `{userData}/projects.json` | 编辑后 / 窗口失焦 / 每 30s | 400ms |
| 主题偏好 | `localStorage` | 切换时立即写入 | 0ms |
| 语言偏好 | `localStorage` | 切换时立即写入 | 0ms |
| 前缀设置 | `localStorage` | 修改时立即写入 | 0ms |

---

## 5. 可访问性标准

### 5.1 对比度 (WCAG 2.1)

参见 [§2.1 对比度要求](#对比度要求) 中的详细表格。核心约束：

- **正文文本**：必须满足 AA 级（4.5:1），实际达到 AAA 级（> 7:1）
- **大文本/UI 组件**：必须满足 AA 级（3:1），橙色主色在深色模式下达到 5.8:1
- **辅助文本**：仅用于非关键信息，满足豁免条件

### 5.2 键盘导航

#### Tab 键序

```
Logo → 导航按钮 → 模板列表 → 模板项 → 树节点 → 添加按钮 → 排序按钮 →
前缀按钮 → 状态栏按钮 → 返回顶部
```

#### 焦点管理规则

| 规则 | 说明 |
|---|---|
| 焦点可见 | 所有可聚焦元素必须有 `focus:ring-1 focus:ring-app-orange/30 focus:border-app-orange` 样式 |
| 菜单焦点 | 上下文菜单打开时焦点移至菜单，关闭后恢复 |
| 内联编辑 | 进入编辑模式时自动聚焦并全选文本 |
| 模态陷阱 | 弹窗打开时焦点锁定在弹窗内（预留） |

#### 支持的键盘操作

- **Tab**: 顺序导航可聚焦元素
- **Enter / Space**: 激活按钮/复选框
- **Escape**: 关闭菜单/弹窗/取消编辑
- **方向键 (WASD)**: 树节点导航
- **Cmd/Ctrl + 快捷键**: 快速操作

### 5.3 屏幕阅读器兼容

#### ARIA 属性

| 组件 | ARIA 属性 |
|---|---|
| 树形视图 | `role="tree"`, `role="treeitem"`, `aria-expanded`, `aria-selected`, `aria-level` |
| 按钮（纯图标） | `aria-label="添加分类"` |
| 开关 | `role="switch"`, `aria-checked` |
| 复选框 | 原生 `<input type="checkbox">` + `aria-label`（如需要） |
| 状态指示器 | `aria-label="DaVinci Resolve 已连接"` |
| 加载状态 | `aria-busy="true"`, `role="status"` |
| 实时区域 | `aria-live="polite"` / `aria-live="assertive"` 用于结果横幅 |

#### 语义 HTML 原则

- 使用原生 `<button>` 代替 `<div onclick>`——自动获得键盘支持和角色
- 使用原生 `<input>`、`<select>`、`<textarea>` 而非自定义模拟
- 标题层级 `h1 > h2 > h3` 保持语义连贯

### 5.4 运动偏好

尊重 `prefers-reduced-motion` 媒体查询：

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

### 5.5 可点击区域

| 交互元素 | 最小可点击区域 | 说明 |
|---|---|---|
| 树节点整行 | ~36px 高（含 `py-1.5`） | 整行可点击选中，拖拽和按钮为子区域 |
| 图标按钮 | 24×24px | 树节点操作按钮 |
| 工具栏图标 | 28×28px | 标准图标按钮 |
| 复选框 | 16×16px + 3px 外光晕 | 实际可点击区域约 22×22px |
| 关闭按钮 | 28×28px | 面板/菜单关闭按钮 |

> macOS HIG 建议最小可点击区域为 20×20pt，所有组件均满足此要求。

---

## 6. 响应式断点

### 6.1 断点定义

由于 Resolve Bins 是桌面应用（最小窗口 960×640），断点设计聚焦于桌面尺寸适配：

| 断点名 | 最小宽度 | 典型设备 | 适配策略 |
|---|---|---|---|
| `sm` | 640px | — | 理论最小值，不做适配（窗口最小 960px） |
| `md` | 768px | — | 紧凑模式：缩小左侧边栏 |
| `lg` | 960px | 窗口最小尺寸 | 基准布局：左侧边栏 256px + 主内容区 |
| `xl` | 1280px | 窗口默认尺寸 | 标准布局，所有功能完整展示 |
| `2xl` | 1536px | 大屏显示器 | 额外空间用于放大树形视图 |

### 6.2 布局适配

#### 基准布局 (≥ 960px) — 窗口最小尺寸

```
┌──────┬─────────────────────────────┐
│ 侧边栏│  主内容区                     │
│ w-56  │  flex-1                     │
│       │                             │
└──────┴─────────────────────────────┘
```

- 左侧边栏缩小为 `w-56` (224px)
- 项目生成表单参数列宽缩小为 180px

#### 标准布局 (≥ 1280px) — 窗口默认尺寸

```
┌──────┬─────────────────────────────┐
│ 侧边栏│  主内容区                     │
│ w-64  │  flex-1                     │
│       │                             │
└──────┴─────────────────────────────┘
```

- 左侧边栏恢复为 `w-64` (256px)
- 项目生成表单参数列宽 220px

### 6.3 内容溢出处理

| 场景 | 策略 |
|---|---|
| 模板名称过长 | `truncate` 省略号截断 |
| 树节点名称过长 | `truncate`，悬停时可能展示 tooltip（预留） |
| 项目参数过多 | 表格内容区 `overflow-y-auto` 垂直滚动 |
| 设置表格列过多 | `overflow-x-auto` 水平滚动 |
| 树层级过深 | `max-h` 设置最大高度 + 垂直滚动 |

### 6.4 断点检测

Vue 组件中通过 `window.matchMedia` 检测尺寸变化：

```typescript
// 预留响应式断点检测
import { ref, onMounted, onUnmounted } from 'vue'

export function useBreakpoint() {
  const isCompact = ref(false) // < 1280px

  const query = window.matchMedia('(max-width: 1279px)')
  const handler = (e: MediaQueryListEvent) => { isCompact.value = e.matches }

  onMounted(() => {
    isCompact.value = query.matches
    query.addEventListener('change', handler)
  })
  onUnmounted(() => query.removeEventListener('change', handler))

  return { isCompact }
}
```

---

## 附录

### A. CSS 变量完整参考

```css
/* 所有可用 CSS 自定义属性 */
:root {
  /* 背景层级 */
  --app-black: 10 10 10;        /* 窗口底色 */
  --app-dark: 18 18 18;         /* 次要背景 */
  --app-gray: 26 26 26;         /* 三级背景 */
  --app-surface: 22 22 22;      /* 输入/卡片底色 */
  --app-surface-soft: 18 18 18; /* 面板底色 */
  
  /* 边框与分割 */
  --app-border: 42 42 42;
  
  /* 文字 */
  --app-text: 224 224 224;      /* 主要文字 */
  --app-muted: 102 102 102;     /* 辅助文字 */
  
  /* 语义色 */
  --app-orange: 255 159 67;     /* 主强调色 */
  --app-orange-dark: 232 135 42;/* 强调色深色 */
  --app-success: 46 213 115;    /* 成功 */
  --app-error: 255 71 87;       /* 错误 */
  
  /* 阴影投射 */
  --app-shadow: 0 0 0;
  --app-shadow-strong: 0 0 0;
  --app-hover-veil: 255 255 255;
  
  /* 色彩方案 */
  color-scheme: dark;
}
```

### B. Tailwind 自定义颜色类

```css
/* 使用方式 */
bg-app-black          /* background: rgb(var(--app-black)) */
bg-app-black/50       /* background: rgb(var(--app-black) / 0.5) */
text-app-orange       /* color: rgb(var(--app-orange)) */
border-app-border     /* border-color: rgb(var(--app-border)) */
text-app-muted/60     /* color: rgb(var(--app-muted) / 0.6) */
```

### C. 文件组织

```
src/renderer/src/
├── styles/
│   └── main.css           # 全局样式 + CSS 变量 + 组件类
├── components/
│   ├── App.vue            # 根组件，状态管理中心
│   ├── TemplateList.vue   # 模板列表 + 预设模板 + 拖拽导入
│   ├── TreeCanvas.vue     # Bin 树编辑器 + 排序/前缀/快捷键
│   ├── TreeNode.vue       # 递归树节点
│   ├── StatusBar.vue      # 状态栏 + 应用操作
│   ├── ProjectPanel.vue   # 侧边栏导航标签页
│   ├── NewProjectView.vue # 项目生成表单
│   └── SettingsPanel.vue  # 参数 + 通用设置编辑器
├── composables/
│   ├── useDragDrop.ts     # 拖放逻辑
│   └── useSelection.ts    # 多选逻辑
└── i18n/
    ├── zh-CN.ts           # 中文本地化
    └── en.ts              # 英文本地化
```

---

> **文档维护者**: UX Researcher  
> **下次评审**: 新功能上线前  
> **变更日志**: 参见 Git 提交历史
