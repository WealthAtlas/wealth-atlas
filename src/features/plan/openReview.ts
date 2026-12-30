const URL = 'http://127.0.0.1:8771/open';

/**
 * Asks the `claude-launcher` on this computer to open Claude Code on the investment review. It knows the
 * command and the prompt: value scripts run in this page, so the page may only name the task.
 */
export async function openReview(): Promise<void> {
  let response: Response;
  try {
    response = await fetch(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'wealth-review' }),
    });
  } catch {
    throw new Error('Claude launcher is not reachable. Start it with claude-launcher/install.sh.');
  }
  if (!response.ok) {
    const { error } = (await response.json()) as { error: string };
    throw new Error(`Claude did not open: ${error}`);
  }
}
