import { ConversationEvaluation, EvaluationRequest } from '../types';
declare class EvaluationService {
    getEvaluationsByConversation(conversationId: string): Promise<ConversationEvaluation[]>;
    extractConversationHistory(conversationId: string): Promise<string>;
    canEvaluateConversation(conversationId: string): Promise<boolean>;
    createEvaluation(request: EvaluationRequest): Promise<ConversationEvaluation>;
    private executeStep1FactCheck;
    private executeStep2SkillEvaluation;
    private parseFactCheckResult;
    private parseSkillEvaluationResult;
    private calculateTotalScore;
    private formatKeyMessagesForPrompt;
    private formatObjectionsForPrompt;
    private getSceneByConversationId;
    private mapRowToEvaluation;
}
export declare const evaluationService: EvaluationService;
export {};
//# sourceMappingURL=evaluationService.d.ts.map