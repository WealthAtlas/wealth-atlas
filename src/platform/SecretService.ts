import { validateSecretName } from '@/shared/Settings';
import { forgetScriptRuns } from './ScriptExecutor';
import { SettingsRepository } from './SettingsRepository';

export class SecretService {
  private readonly settingsRepository = new SettingsRepository();

  /** Names only: a saved value is never shown again. */
  public async names(): Promise<string[]> {
    return Object.keys((await this.settingsRepository.get()).secrets ?? {}).sort();
  }

  public async set(name: string, value: string): Promise<void> {
    const problem = validateSecretName(name);
    if (problem) throw new Error(problem);
    if (value.trim() === '') throw new Error('A secret needs a value');
    await this.settingsRepository.setSecret(name, value.trim());
    forgetScriptRuns();
  }

  public async remove(name: string): Promise<void> {
    await this.settingsRepository.setSecret(name, undefined);
    forgetScriptRuns();
  }
}
