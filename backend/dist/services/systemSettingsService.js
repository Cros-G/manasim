"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.systemSettingsService = void 0;
const database_1 = require("../models/database");
class SystemSettingsService {
    async getSettings() {
        const row = await database_1.db.get('SELECT * FROM system_settings LIMIT 1');
        if (!row) {
            const defaultSettings = {
                memory_window_size: 10,
                default_model: 'chatbot-faq-azure-gpt-4o',
                evaluation_enabled: true,
                evaluation_default_model: 'chatbot-faq-azure-gpt-4o',
                psychological_state_model: 'chatbot-faq-azure-gpt-4o',
                process_overview_model: 'chatbot-faq-azure-gpt-4o',
                active_ma_variant: 'classic',
                active_ma_language: 'zh',
                updated_at: new Date()
            };
            await this.updateSettings(defaultSettings);
            return defaultSettings;
        }
        return {
            memory_window_size: row.memory_window_size,
            default_model: row.default_model,
            evaluation_enabled: row.evaluation_enabled === 1,
            evaluation_default_model: row.evaluation_default_model,
            psychological_state_model: row.psychological_state_model,
            process_overview_model: row.process_overview_model,
            active_ma_variant: (row.active_ma_variant || 'classic'),
            active_ma_language: (row.active_ma_language || 'zh'),
            updated_at: new Date(row.updated_at)
        };
    }
    async updateSettings(settings) {
        const now = new Date().toISOString();
        const existing = await database_1.db.get('SELECT id FROM system_settings LIMIT 1');
        if (existing) {
            await database_1.db.run(`UPDATE system_settings SET 
         memory_window_size = COALESCE(?, memory_window_size),
         default_model = COALESCE(?, default_model),
         evaluation_enabled = COALESCE(?, evaluation_enabled),
         evaluation_default_model = COALESCE(?, evaluation_default_model),
         psychological_state_model = COALESCE(?, psychological_state_model),
         process_overview_model = COALESCE(?, process_overview_model),
         active_ma_variant = COALESCE(?, active_ma_variant),
         active_ma_language = COALESCE(?, active_ma_language),
         updated_at = ?`, [
                settings.memory_window_size,
                settings.default_model,
                settings.evaluation_enabled !== undefined ? (settings.evaluation_enabled ? 1 : 0) : undefined,
                settings.evaluation_default_model,
                settings.psychological_state_model,
                settings.process_overview_model,
                settings.active_ma_variant,
                settings.active_ma_language,
                now
            ]);
        }
        else {
            await database_1.db.run(`INSERT INTO system_settings (memory_window_size, default_model, evaluation_enabled, evaluation_default_model, psychological_state_model, process_overview_model, active_ma_variant, active_ma_language, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
                settings.memory_window_size || 10,
                settings.default_model || 'chatbot-faq-azure-gpt-4o',
                settings.evaluation_enabled ? 1 : 0,
                settings.evaluation_default_model || 'chatbot-faq-azure-gpt-4o',
                settings.psychological_state_model || 'chatbot-faq-azure-gpt-4o',
                settings.process_overview_model || 'chatbot-faq-azure-gpt-4o',
                settings.active_ma_variant || 'classic',
                settings.active_ma_language || 'zh',
                now
            ]);
        }
        return this.getSettings();
    }
    async getDefaultModel() {
        const settings = await this.getSettings();
        return settings.default_model;
    }
    async getMemoryWindowSize() {
        const settings = await this.getSettings();
        return settings.memory_window_size;
    }
    async getPsychologicalStateModel() {
        const settings = await this.getSettings();
        return settings.psychological_state_model;
    }
    async isEvaluationEnabled() {
        const settings = await this.getSettings();
        return settings.evaluation_enabled;
    }
    async getEvaluationDefaultModel() {
        const settings = await this.getSettings();
        return settings.evaluation_default_model;
    }
    async getProcessOverviewModel() {
        const settings = await this.getSettings();
        return settings.process_overview_model;
    }
    async getActiveMAVariant() {
        const settings = await this.getSettings();
        return settings.active_ma_variant;
    }
    async setActiveMAVariant(variant) {
        await this.updateSettings({ active_ma_variant: variant });
    }
    async getActiveMALanguage() {
        const settings = await this.getSettings();
        return settings.active_ma_language;
    }
    async setActiveMALanguage(language) {
        await this.updateSettings({ active_ma_language: language });
    }
}
exports.systemSettingsService = new SystemSettingsService();
//# sourceMappingURL=systemSettingsService.js.map