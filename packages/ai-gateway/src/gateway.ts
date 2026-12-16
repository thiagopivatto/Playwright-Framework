import { NoopAiProvider, OpenAiCompatibleProvider } from './providers.js';
import type { AiCompletionResult, AiGatewayOptions, AiProvider } from './types.js';

export class AiGateway {
  private readonly provider: AiProvider;
  readonly enabled: boolean;

  constructor(options: AiGatewayOptions = {}) {
    this.enabled = Boolean(options.enabled);
    const baseUrl = options.baseUrl ?? process.env.UQE_AI_BASE_URL;
    const apiKey = options.apiKey ?? process.env.UQE_AI_API_KEY;
    const model = options.model ?? process.env.UQE_AI_MODEL ?? 'gpt-4o-mini';

    if (this.enabled && baseUrl && apiKey) {
      this.provider = new OpenAiCompatibleProvider(baseUrl, apiKey, model);
    } else {
      this.provider = new NoopAiProvider();
    }
  }

  status(): { enabled: boolean; provider: string; live: boolean } {
    return {
      enabled: this.enabled,
      provider: this.provider.id,
      live: this.provider.id !== 'noop',
    };
  }

  async explainFailure(input: {
    testName: string;
    status: string;
    error?: string;
    engineId?: string;
  }): Promise<AiCompletionResult> {
    return this.provider.complete({
      system: 'You are a QA assistant. Explain the failure briefly and suggest next debug steps.',
      prompt: `Test: ${input.testName}\nEngine: ${input.engineId ?? 'unknown'}\nStatus: ${input.status}\nError: ${input.error ?? 'n/a'}`,
    });
  }

  async suggestHealing(input: {
    selectorOrError: string;
    pageContext?: string;
  }): Promise<AiCompletionResult> {
    return this.provider.complete({
      system:
        'You suggest safer Playwright selectors. Return a short suggestion only. Do not invent credentials.',
      prompt: `Broken selector/error: ${input.selectorOrError}\nContext: ${input.pageContext ?? 'n/a'}`,
    });
  }
}

export function createAiGateway(options?: AiGatewayOptions): AiGateway {
  return new AiGateway(options);
}
