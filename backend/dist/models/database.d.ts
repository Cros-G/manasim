declare class Database {
    private db;
    constructor();
    private initializeTables;
    private initializeManasimPrompts;
    private initializeManasimExampleScenario;
    run(sql: string, params?: any[]): Promise<void>;
    get<T>(sql: string, params?: any[]): Promise<T | undefined>;
    all<T>(sql: string, params?: any[]): Promise<T[]>;
    close(): Promise<void>;
}
export declare const db: Database;
export {};
//# sourceMappingURL=database.d.ts.map