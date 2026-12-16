import { redactSensitiveString } from '@uqe/security';
import type { AiCompletionRequest, AiCompletionResult, AiProvider } from './types.js';

export class NoopAiProvider implements AiProvider {
  readonly id = 'noop';

  async complete(request: AiCompletionRequest): Promise<AiCompletionResult> {
    const preview = redactSensitiveString(request.prompt).slice(0, 180);
    return {
      provider: this.id,
      offline: true,
      text: `AI disabled (noop). Configure UQE_AI_BASE_URL + UQE_AI_API_KEY and set ai.enabled=true. Prompt preview: ${preview}`,
    };
  }
}

export class OpenAiCompatibleProvider implements AiProvider {
  readonly id = 'openai-compatible';

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly model = 'gpt-4o-mini',
  ) {}

  async complete(request: AiCompletionRequest): Promise<AiCompletionResult> {
    const url = `${this.baseUrl.replace(/\/$/, '')}/chat/completions`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          ...(request.system
            ? [{ role: 'system', content: redactSensitiveString(request.system) }]
            : []),
          { role: 'user', content: redactSensitiveString(request.prompt) },
        ],
        temperature: 0.2,
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`AI provider HTTP ${response.status}: ${body.slice(0, 200)}`);
    }

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = json.choices?.[0]?.message?.content?.trim() || '(empty AI response)';
    return { provider: this.id, offline: false, text };
  }
}
