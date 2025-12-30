import { Scene, Role } from '../types';
export interface Prompt {
    id: string;
    name: string;
    category: 'system' | 'persona' | 'evaluation';
    template: string;
    version: number;
    is_active: boolean;
    variables: string[];
    created_at: Date;
    updated_at: Date;
}
export interface PromptCreateRequest {
    name: string;
    category: 'system' | 'persona' | 'evaluation';
    template: string;
    variables?: string[];
}
declare class PromptService {
    getAllPrompts(): Promise<Prompt[]>;
    getPromptById(id: string): Promise<Prompt>;
    getPromptByName(name: string): Promise<Prompt>;
    getActivePromptByCategory(category: 'system' | 'persona' | 'evaluation' | 'fact_check' | 'skill_evaluation' | 'process_overview'): Promise<Prompt | null>;
    getActivePromptByName(name: string): Promise<Prompt | null>;
    createPrompt(promptData: PromptCreateRequest): Promise<Prompt>;
    updatePrompt(id: string, promptData: Partial<PromptCreateRequest>): Promise<Prompt>;
    deletePrompt(id: string): Promise<void>;
    activatePrompt(id: string): Promise<Prompt>;
    getPromptVersions(name: string): Promise<Prompt[]>;
    getVersionStats(): Promise<Array<{
        name: string;
        category: string;
        versions: number;
        active_version: number;
    }>>;
    migrateCoachToSystem(): Promise<void>;
    renderPrompt(category: 'system' | 'persona' | 'evaluation', variables: Record<string, any>): Promise<string>;
    buildSystemPrompt(scene: Scene | undefined, role: Role | undefined, templateId?: string, initialPsychologicalState?: string): Promise<string>;
    private replaceVariables;
    replaceTemplateVariables(template: string, variables: Record<string, any>): string;
    private mapRowToPrompt;
    private static parseVariables;
    initializeDefaultPrompts(): Promise<void>;
}
export declare const promptService: PromptService;
export {};
//# sourceMappingURL=promptService.d.ts.map