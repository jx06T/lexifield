---
name: tailwind-color-system
description: >-
  Tailwind CSS v4 配色系統設計指引。任何以 Tailwind v4 + Vite 為基礎的新專案，
  在建立 index.css @theme 區塊、定義品牌色、進行 Dark Mode 設定，或審查元件是否出現
  直接色碼（hex / rgb）時，必須載入此文件。觸發條件：寫 @theme、定義 Token、
  設定 Dark Mode、審查 className 是否出現 bg-[#...] 等 arbitrary 色碼。
---

# Tailwind CSS v4 — 配色系統設計指引

## 適用時機

- 新專案初始化配色系統
- 定義或修改 @theme Token
- 審查元件是否違反「禁止直接色碼」規則
- Dark Mode 切換機制設計
- v3 至 v4 遷移工作

## 核心執行規則

**建立 Token 後，整個代碼庫任何地方都不得出現直接色碼。此規則不設例外。**

| 禁止寫法 | 正確替代 |
|---|---|
| `className="bg-[#6366F1]"` | `className="bg-primary"` |
| `className="text-gray-500"` | `className="text-text-muted"` |
| `style={{ color: '#374151' }}` | `style={{ color: 'var(--color-text-main)' }}` |
| `border: '1px solid #E5E7EB'` | `className="border border-border-subtle"` |
| `fill="#xxx"` (SVG inline) | `fill="currentColor"` + 父層 `className="text-primary"` |
| `ctx.fillStyle = '#xxx'` (Canvas) | 由 props 傳入，props 來自上層 Token 解析 |
| `bg-[#xxx]/20` | `bg-primary/20`（Token + opacity modifier） |
| `className="text-blue-500"` | 定義對應語意 Token 後使用 |

---

## CSS-first 配置

在 Tailwind v4 的入口 CSS 使用 `@theme` 定義本專案的主色、頁面背景、表面、文字、邊線及狀態色。所有色值依當前產品設計與文字對比選擇；元件引用語意 token，例如 `bg-surface` 與 `text-text-main`。

若產品支援深色模式，在樣式層覆寫相同 token，並驗證各頁的文字、焦點與互動狀態。