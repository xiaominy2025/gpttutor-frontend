// Conservative UTF-8 input bound, identical to the accepted Advisor bound.
export function boundAdvisorInputTokens({ input }) {
  return 256 + input.reduce((bytes, { content }) => bytes + Buffer.byteLength(content, 'utf8'), 0);
}
