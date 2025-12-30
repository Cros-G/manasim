import { ParsedAIResponse } from '../types';
export declare class AIResponseParser {
    parseResponse(aiResponse: string): ParsedAIResponse;
    private extractPsychologicalStateUpdate;
    private extractProgressStatus;
    private extractKeyPointsUpdate;
    private extractResponse;
    private extractJsonFromContent;
    private extractAndRepairJson;
    private repairCommonJsonIssues;
    private attemptPartialParsing;
}
export declare const aiResponseParser: AIResponseParser;
//# sourceMappingURL=aiResponseParser.d.ts.map