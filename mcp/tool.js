/** What every tool shares: its answer as JSON text, and the mark of a tool that changes nothing. */
export const text = value => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });
export const readOnly = { readOnlyHint: true };
