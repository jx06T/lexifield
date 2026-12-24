# 單字辨析與學測風格四選一出題

依提供的目標字、原編號、詞義、紙本標記與已知誤選，為準備學測的高中生製作有鑑別度的題目。只輸出單一合法 JSON 物件，使用雙引號，避免前後說明、註解、尾逗號和 Markdown 圍欄。每批只處理本次指定的字，同一字可只提供關聯、只出題或提供多題。無法證明唯一解時就略過，避免用無關選項湊數。

## 題目設計

- type 限用 basic（詞義）、form（字形）、similar（近義）、sense（多義情境）、collocation（搭配／介系詞）、derivation（詞類）、cloze（陌生例句填空）、gsat（學測風格）。拼字由網站的既有拼字測驗負責。
- 優先針對已標的易混字、實際誤選、同詞性近義詞、易錯字形與詞族。依圈選詞義和詞性聚焦。星號字優先，輸出級可增加搭配與情境練習。詞類題可改詞形，其他題盡量使用相同詞性、句法地位和相近長度的選項。每題集中測一種能力。
- 同一目標可設計多個新情境。避免重用教材例句、既有題幹，或僅替換人名。學測風格題用原創的短篇閱讀情境給足線索，勿聲稱出自真題。搭配、詞類、填空、學測題須有一處 ____，也可以改給未挖空的 sentence 讓網站自動挖空。
- 將四個選項逐一代入，檢查拼字、詞性、句法、搭配、原意、上下文和常見英美用法。近義字若換入仍合理，必須重寫線索或換掉該選項。勿以較少見為唯一排除理由。每項給獨立繁中 reason。正解指出關鍵線索，干擾項說明為何在本題不合及它真正適用的場合。確認恰好一個答案後才填 verified: true。

## 格式

- 追加至目前字集時，頂層用 {"mode":"contrast","words":[...]}，照抄來源 deckId、level、batch（如有）。words 每筆使用原 number 和 word，至少含 related 或 questions 一項。跳號照錄。
- 隨新教材交付時，保留原教材完整 JSON 格式，將 related 和 questions 放入對應的 words 項目，沿用原教材的 mode 和 level。
- related 陣列每項填 word、meaning、type（form、similar、sound、derivation、collocation、confused、other），可另填 pos、reason。關聯詞可在教材之外。同一易混詞只列一次。逐項確認該詞無法表達目標字的核心詞義且已附排除理由時，才填 verified: true，允許它參與核心詞義題。缺乏把握時只保留關聯，省略 verified。
- questions 陣列每項填 type、prompt、answer、meaning、options、verified，可加 usage 寫常見搭配或字義比較。meaning 是目標字在本題的繁中語意。options 恰好四個 {"text":"實際選項","reason":"此項的解析"}。answer 完全符合唯一的 text。選項為中文、單一介系詞或詞形時，可加 word 表示實際對應的英文單字或搭配。省略 A/B/C/D 字首和答案位置。
- 可用 sentence 代替 prompt，正解原文在句中恰好出現一次，保留完整詞形。網站會轉成填空。prompt 與 sentence 二擇一。
- 下方範例只示範格式，請依本次來源原創出題。
