/** Puts a question to Claude: the Claude Code CLI on the user's subscription, run by the runner. */
import { Ended, openTerminal, resultOf, startProgram } from './Runner';

const SETTINGS = 'claude.settings';
export const MODELS = [
  'claude-opus-5-6',
  'claude-sonnet-5-6',
  'claude-haiku-5-5',
  'claude-fable-5-2',
];
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const TIMEOUT_MS = 300_000;
const MAX_TURNS = 10; // searches and thinking per question
const HOUR_MS = 3_600_000;
/** Against a fault that asks for ever. */
const AN_HOUR = 60;
const asked: number[] = []; // when, in the last hour

/** In this browser only: a synced command would let another device choose what runs here. */
export interface ClaudeSettings {
  /** What runs Claude Code, with its own arguments. */
  command: string;
  model: string;
  effort: string;
}

export function claudeSettings(): ClaudeSettings {
  let saved: Partial<ClaudeSettings> = {};
  try {
    saved = (JSON.parse(localStorage.getItem(SETTINGS) ?? '{}') as Partial<ClaudeSettings>) ?? {};
  } catch {
    // Unreadable: the usual ones.
  }
  return {
    // It names its provider: `claude-personal` alone uses the one that was used last.
    command: saved.command || 'claude-personal --provider anthropic',
    model: saved.model || MODELS[0],
    effort: saved.effort || EFFORTS[0],
  };
}

export function saveClaudeSettings({ command, model, effort }: ClaudeSettings): void {
  if (!command.trim() || /[\r\n\0]/.test(command)) throw new Error('Write the command of Claude');
  localStorage.setItem(SETTINGS, JSON.stringify({ command: command.trim(), model, effort }));
}

export interface Question {
  system: string;
  prompt: string;
  /** JSON schema of the answer. */
  schema: object;
  /** With web search, or with no tool at all. */
  search: boolean;
}

/** Web search at most: no files, settings, hooks or MCP servers, and no saved session. */
export function argumentsFor(
  { system, schema, search }: Question,
  { model, effort }: Pick<ClaudeSettings, 'model' | 'effort'>
): string[] {
  const tools = search ? 'WebSearch' : '';
  return [
    ...['-p', '--output-format', 'json', '--model', model, '--effort', effort],
    `--system-prompt=${system}`, // with "=", so that a text that starts with a dash stays a value
    ...['--json-schema', JSON.stringify(schema), '--tools', tools],
    ...(tools ? ['--allowedTools', tools] : []),
    ...['--permission-mode', 'dontAsk', '--setting-sources', '', '--strict-mcp-config'],
    ...['--no-session-persistence', '--max-turns', String(MAX_TURNS)],
  ];
}

/** The answer in the shape of the schema, or an error for the user. */
export function readAnswer({ code, stdout, stderr, stopped }: Ended): Record<string, unknown> {
  if (stopped === 'time') throw new Error(`Claude took longer than ${TIMEOUT_MS / 60_000} minutes`);
  let said: { is_error?: boolean; result?: unknown; structured_output?: unknown };
  try {
    said = JSON.parse(stdout);
  } catch {
    throw new Error(`Claude failed: ${(stderr || stdout).trim().slice(-300)}`);
  }
  if (code || said.is_error) {
    throw new Error(
      `Claude failed: ${String(said.result || stderr)
        .trim()
        .slice(-300)}`
    );
  }
  const answer = said.structured_output;
  if (typeof answer !== 'object' || answer === null) {
    throw new Error("Claude's answer was not in the shape asked for");
  }
  return answer as Record<string, unknown>;
}

/** How many more questions the hour takes. */
export function questionsLeft(): number {
  while (asked[0] < Date.now() - HOUR_MS) asked.shift();
  return AN_HOUR - asked.length;
}

/** Starts a question; `answerTo` waits for it, also after the page was loaded again. */
export async function ask(question: Question): Promise<string> {
  if (questionsLeft() <= 0) throw new Error(`Claude was asked ${AN_HOUR} times in the last hour`);
  asked.push(Date.now());
  const { command, ...how } = claudeSettings();
  const [program, ...own] = command.split(/\s+/);
  const args = [...own, ...argumentsFor(question, how)];
  return startProgram({ program, args, input: question.prompt, timeoutMs: TIMEOUT_MS });
}

export const answerTo = async (job: string) => readAnswer(await resultOf(job));

/** One short question: is Claude there, and signed in? */
export async function testClaude(): Promise<void> {
  const schema = {
    type: 'object',
    required: ['ready'],
    properties: { ready: { type: 'boolean' } },
  };
  const prompt = 'Answer that you are ready.';
  await answerTo(await ask({ prompt, system: 'You answer a test.', schema, search: false }));
}

/** Claude Code in a terminal, in this repo's folder, with no task: for what no page asks. */
export async function openClaude(): Promise<void> {
  await openTerminal('Wealth Atlas', 'wealth-atlas', claudeSettings().command);
}
