import { PsychologicalState, PsychologicalStateUpdate, ProgressStatus, KeyPointsUpdate } from '../types';
export declare class PsychologicalStateManager {
    initializeFromPrompt(systemPrompt: string): PsychologicalState;
    private createDefaultState;
    private parseNewStateContent;
    updatePsychologicalState(currentState: PsychologicalState, update: PsychologicalStateUpdate): PsychologicalState;
    private deepMergeCustomerState;
    private updateConcernPointsArray;
    private updateKeyObjectionsArray;
    private updateDemandsArray;
    private updateEscalationsArray;
    generateStateText(state: PsychologicalState): string;
    private generateLegacyStateText;
    updateKeyPoints(currentState: PsychologicalState, update: KeyPointsUpdate): PsychologicalState;
    updateProgressStatus(currentState: PsychologicalState, progressStatus: ProgressStatus): PsychologicalState;
    private legacyUpdateKeyPoints;
    private parseRawJsonContent;
    private appendSummary;
}
export declare const psychologicalStateManager: PsychologicalStateManager;
//# sourceMappingURL=psychologicalStateManager.d.ts.map