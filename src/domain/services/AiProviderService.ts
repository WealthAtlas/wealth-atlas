import { LlmError, testConnection } from '@/data/llm/LlmClient';
import { DEFAULT_PRESET_ID, findPreset, LLM_PRESETS, LlmPreset } from '@/data/llm/presets';
import {
  getStoredAiProviderSettings,
  isLlmConfigured,
  isLocalEndpoint,
  saveAiProviderSettings,
} from '@/data/llm/state';
import { IAiProviderSettings } from '../entities/shared/Settings';

/** The provider settings as the form edits them: every field filled in. */
export interface AiProviderForm {
  presetId: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}

const FIELDS = ['presetId', 'baseUrl', 'apiKey', 'model'] as const;

export function isSameAiProviderForm(a: AiProviderForm, b: AiProviderForm): boolean {
  return FIELDS.every(field => a[field] === b[field]);
}

/** Fills the blanks from the preset, which is what the request will use. */
function toForm(ai: IAiProviderSettings): AiProviderForm {
  const presetId = ai.presetId ?? DEFAULT_PRESET_ID;
  const preset = findPreset(presetId);
  return {
    presetId,
    baseUrl: ai.baseUrl ?? preset?.baseUrl ?? '',
    apiKey: ai.apiKey ?? '',
    model: ai.model ?? preset?.defaultModel ?? '',
  };
}

/**
 * The inverse: a field left at its preset default is stored as unset, so it
 * keeps following the preset — including if a later release ships a new endpoint
 * for it. Only what the user actually changed is pinned.
 */
function toStored(form: AiProviderForm): IAiProviderSettings {
  const preset = findPreset(form.presetId);
  return {
    presetId: form.presetId,
    baseUrl: form.baseUrl === (preset?.baseUrl ?? '') ? undefined : form.baseUrl,
    apiKey: form.apiKey,
    model: form.model === (preset?.defaultModel ?? '') ? undefined : form.model,
  };
}

/** The AI provider configuration, for the Settings form. Synced with the settings row. */
export class AiProviderService {
  public readonly presets: LlmPreset[] = LLM_PRESETS;

  /** Read from the in-memory cache, so a form can start filled rather than flash empty. */
  public currentForm(): AiProviderForm {
    return toForm(getStoredAiProviderSettings());
  }

  public async getForm(): Promise<AiProviderForm> {
    return this.currentForm();
  }

  public async saveForm(form: AiProviderForm): Promise<void> {
    await saveAiProviderSettings(toStored(form));
  }

  /** Empties the block outright, rather than writing the default preset back as a choice. */
  public async clear(): Promise<void> {
    await saveAiProviderSettings({});
  }

  /** Switching provider takes its endpoint and model, and drops the key rather than reuse it on a new host. */
  public formForPreset(presetId: string): AiProviderForm {
    const preset = findPreset(presetId);
    return {
      presetId,
      baseUrl: preset?.baseUrl ?? '',
      model: preset?.defaultModel ?? '',
      apiKey: '',
    };
  }

  public isConfigured(): boolean {
    return isLlmConfigured();
  }

  /** Ollama and other local endpoints do not need a key. */
  public needsApiKey(baseUrl: string): boolean {
    return !isLocalEndpoint(baseUrl);
  }

  /** Tests the saved configuration. Resolves to a message for the user; rejects with one. */
  public async testConnection(): Promise<string> {
    try {
      return `Connected. ${await testConnection()} responded correctly.`;
    } catch (error) {
      throw new Error(error instanceof LlmError ? error.message : `Test failed: ${String(error)}`);
    }
  }
}
