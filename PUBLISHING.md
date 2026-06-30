# 发布到 GitHub / Gitee

## 准备
- 确认 `README.md`、`LICENSE`、`SHORTCUTS_AND_INTERACTIONS.md` 已包含在仓库中
- 确认 `dist/`、`release/`、`node_modules/` 不会被提交
- 确认没有 `.env`、密钥、Token 等敏感文件

## 本地初始化
```bash
git init
git branch -M main
git add .
git commit -m "Initial open source release"
```

## 绑定远程
```bash
git remote add github <GitHub仓库地址>
git remote add gitee <Gitee仓库地址>
```

## 推送
```bash
git push -u github main
git push -u gitee main
```

## 后续发布
- 每次正式发布前，先更新版本号和变更说明
- 需要安装包时，再生成 `release/` 下的产物并上传到 Releases
- 建议为正式版打 tag，例如 `v1.0.0`
