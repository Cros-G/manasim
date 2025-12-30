export interface VariableConfig {
    id: string;
    name: string;
    default_value: string;
    description: string;
    category: 'role' | 'scene' | 'system' | 'evaluation';
    is_system: boolean;
    created_at: Date;
    updated_at: Date;
}
declare class VariableService {
    getAllVariables(): Promise<VariableConfig[]>;
    getVariableById(id: string): Promise<VariableConfig>;
    updateVariable(id: string, data: Partial<{
        default_value: string;
        description: string;
    }>): Promise<VariableConfig>;
    getSampleVariables(): Promise<Record<string, string>>;
    getVariablesByCategory(category: 'role' | 'scene' | 'system' | 'evaluation'): Promise<VariableConfig[]>;
    getVariableByName(variableName: string): Promise<VariableConfig>;
    generateSceneContentVariable(sceneId: string): Promise<string>;
    getTemplatePsychologicalState(_templateId: string): Promise<string>;
    generateKeyMessagesWithSemanticPoints(sceneId: string): Promise<string>;
    generateKeyMessagesWithSemanticPointsByIds(sceneId: string, messageIds: string[]): Promise<string>;
    generateObjectionsWithSemanticPoints(sceneId: string): Promise<string>;
    generateObjectionsWithSemanticPointsByIds(sceneId: string, objectionIds: string[]): Promise<string>;
    generateEvaluationStandardYaml(standardId: string): Promise<string>;
    getSceneDialogProcedure(sceneId: string): Promise<string>;
    getSceneStageDetails(sceneId: string): Promise<string>;
    getSceneEndingSign(sceneId: string): Promise<string>;
    private mapRowToVariable;
}
export declare const variableService: VariableService;
export {};
//# sourceMappingURL=variableService.d.ts.map