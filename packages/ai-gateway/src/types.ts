export interface AiCompletionRequest {
  readonly prompt: string;
  readonly system?: string;
}

export interface AiCompletionResult {
  readonly provider: string;
  readonly text: string;
  readonly offline: boolean;
}

export interface AiProvider {
  readonly id: string;
  complete(request: AiCompletionRequest): Promise<AiCompletionResult>;
}

export interface AiGatewayOptions {
  readonly enabled?: boolean;
  readonly baseUrl?: string;
  readonly apiKey?: string;
  readonly model?: string;
}
