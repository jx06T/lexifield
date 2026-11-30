const abbreviations = { sth: 'something', sb: 'somebody' }

export function prepareSpeechText(text) {
  return text.replace(
    /(^|[^\p{L}\p{M}\p{N}_])(sth|sb)(?![\p{L}\p{M}\p{N}_])/giu,
    (_, separator, abbreviation) =>
      separator + abbreviations[abbreviation.toLowerCase()],
  )
}
