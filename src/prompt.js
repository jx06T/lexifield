const supplementBlock =
  /<!-- textbook-supplement:start -->\r?\n### 教材補充\r?\n\r?\n([\s\S]*?)\r?\n<!-- textbook-supplement:end -->\r?\n\r?\n/

export function createPrompt(template) {
  const block = template.match(supplementBlock)
  if (!block) throw Error('找不到提示詞的教材補充區。')

  return {
    defaultSupplement: block[1],
    compose(supplement) {
      const text = supplement.trim()
      const section = text ? '### 教材補充\n\n' + text + '\n\n' : ''
      return template.replace(supplementBlock, () => section)
    },
  }
}
