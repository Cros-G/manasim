import { SystemSettings, SystemSettingsUpdateRequest } from '../types';
declare class SystemSettingsService {
    getSettings(): Promise<SystemSettings>;
    updateSettings(settings: SystemSettingsUpdateRequest): Promise<SystemSettings>;
    getDefaultModel(): Promise<string>;
    getMemoryWindowSize(): Promise<number>;
    getPsychologicalStateModel(): Promise<string>;
    isEvaluationEnabled(): Promise<boolean>;
    getEvaluationDefaultModel(): Promise<string>;
    getProcessOverviewModel(): Promise<string>;
    getActiveMAVariant(): Promise<'classic' | 'h'>;
    setActiveMAVariant(variant: 'classic' | 'h'): Promise<void>;
    getActiveMALanguage(): Promise<'zh' | 'en'>;
    setActiveMALanguage(language: 'zh' | 'en'): Promise<void>;
    getActiveManasimLanguage(): Promise<'zh' | 'en'>;
    setActiveManasimLanguage(language: 'zh' | 'en'): Promise<void>;
    getEvalDiagnoserModel(): Promise<string>;
}
export declare const systemSettingsService: SystemSettingsService;
export {};
//# sourceMappingURL=systemSettingsService.d.ts.map