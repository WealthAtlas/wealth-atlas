import { expect, it } from 'vitest';
import { argumentsFor, readAnswer } from './Claude';

const question = { system: '-s', prompt: 'Hi', schema: { type: 'object' }, search: false };
const how = { model: 'claude-x', effort: 'low' };

it('gives Claude web search or no tool at all, and nothing of the user', () => {
  const args = argumentsFor(question, how);
  expect(args[args.indexOf('--tools') + 1]).toBe('');
  expect(args[args.indexOf('--setting-sources') + 1]).toBe('');
  expect(args).not.toContain('--allowedTools');
  expect(args).toContain('--strict-mcp-config');
  expect(args).toContain('--system-prompt=-s');
  const searching = argumentsFor({ ...question, search: true }, how);
  expect(searching[searching.indexOf('--tools') + 1]).toBe('WebSearch');
  expect(searching[searching.indexOf('--allowedTools') + 1]).toBe('WebSearch');
});

it('reads the answer, or says why there is none', () => {
  const said = (x: object, code = 0) =>
    readAnswer({ code, stdout: JSON.stringify(x), stderr: '', stopped: '' });
  expect(said({ structured_output: { x: 1 } })).toEqual({ x: 1 });
  expect(() => said({ is_error: true, result: 'limit reached' }, 1)).toThrow('limit reached');
  expect(() => said({ result: 'hello' })).toThrow('not in the shape');
  expect(() => readAnswer({ code: 1, stdout: '', stderr: 'oh no', stopped: '' })).toThrow('oh no');
  expect(() => readAnswer({ code: null, stdout: '', stderr: '', stopped: 'time' })).toThrow(
    'longer'
  );
});
