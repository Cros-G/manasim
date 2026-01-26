import OpenAI from 'openai';
import { Role, Message } from '../types';
declare class OpenAIService {
    private openaiClient;
    private aliyunClient?;
    constructor();
    getClient(model: string): OpenAI;
    generateResponse(task: any | undefined, role: Role | undefined, messages: Message[], memoryWindowSize?: number, model?: string, customSystemPrompt?: string): Promise<string>;
    private buildConversationHistory;
    healthCheck(): Promise<boolean>;
    chatStream(model: string, systemPrompt: string, userMessage: string): AsyncGenerator<string, void, unknown>;
    chatStreamWithUsage(model: string, systemPrompt: string, userMessage: string): {
        stream: AsyncGenerator<string, void, unknown>;
        getUsage: () => {
            promptTokens: number;
            completionTokens: number;
            totalTokens: number;
        };
    };
}
export declare const openaiService: OpenAIService;
export {};
//# sourceMappingURL=openaiService.d.ts.map