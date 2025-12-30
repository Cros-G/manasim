# 场景数据模型设计

## 数据库表结构

### 1. scenes (场景主表)
```sql
CREATE TABLE scenes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('phases', 'goals', 'freeform')),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 2. scene_phases (场景环节表 - 模式1)
```sql
CREATE TABLE scene_phases (
  id TEXT PRIMARY KEY,
  scene_id TEXT NOT NULL,
  name TEXT NOT NULL,
  order_index INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (scene_id) REFERENCES scenes (id) ON DELETE CASCADE
);
```

### 3. scene_key_speeches (关键话术表 - 模式1)
```sql
CREATE TABLE scene_key_speeches (
  id TEXT PRIMARY KEY,
  phase_id TEXT NOT NULL,
  speech TEXT NOT NULL,
  order_index INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (phase_id) REFERENCES scene_phases (id) ON DELETE CASCADE
);
```

### 4. scene_key_behaviors (关键行为表 - 模式1)
```sql
CREATE TABLE scene_key_behaviors (
  id TEXT PRIMARY KEY,
  phase_id TEXT NOT NULL,
  behavior TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('positive', 'negative')),
  order_index INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (phase_id) REFERENCES scene_phases (id) ON DELETE CASCADE
);
```

### 5. scene_key_qas (关键问答表 - 模式1)
```sql
CREATE TABLE scene_key_qas (
  id TEXT PRIMARY KEY,
  phase_id TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  order_index INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (phase_id) REFERENCES scene_phases (id) ON DELETE CASCADE
);
```

### 6. scene_goals (场景目标表 - 模式2)
```sql
CREATE TABLE scene_goals (
  id TEXT PRIMARY KEY,
  scene_id TEXT NOT NULL,
  name TEXT NOT NULL,
  achievement_condition TEXT NOT NULL,
  order_index INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (scene_id) REFERENCES scenes (id) ON DELETE CASCADE
);
```

### 7. scene_freeform (自由填写表 - 模式3)
```sql
CREATE TABLE scene_freeform (
  id TEXT PRIMARY KEY,
  scene_id TEXT NOT NULL UNIQUE,
  content TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (scene_id) REFERENCES scenes (id) ON DELETE CASCADE
);
```

## TypeScript 接口定义

### 基础接口
```typescript
export interface Scene {
  id: string;
  name: string;
  description: string;
  mode: 'phases' | 'goals' | 'freeform';
  created_at: Date;
  updated_at: Date;
  
  // 根据模式包含不同的数据
  phases?: ScenePhase[];      // 模式1
  goals?: SceneGoal[];        // 模式2
  freeform?: SceneFreeform;   // 模式3
}

// 模式1：分环节
export interface ScenePhase {
  id: string;
  scene_id: string;
  name: string;
  order_index: number;
  key_speeches: SceneKeySpeech[];
  key_behaviors: SceneKeyBehavior[];
  key_qas: SceneKeyQA[];
  created_at: Date;
}

export interface SceneKeySpeech {
  id: string;
  phase_id: string;
  speech: string;
  order_index: number;
  created_at: Date;
}

export interface SceneKeyBehavior {
  id: string;
  phase_id: string;
  behavior: string;
  type: 'positive' | 'negative';
  order_index: number;
  created_at: Date;
}

export interface SceneKeyQA {
  id: string;
  phase_id: string;
  question: string;
  answer: string;
  order_index: number;
  created_at: Date;
}

// 模式2：分目标
export interface SceneGoal {
  id: string;
  scene_id: string;
  name: string;
  achievement_condition: string;
  order_index: number;
  created_at: Date;
}

// 模式3：自由填写
export interface SceneFreeform {
  id: string;
  scene_id: string;
  content: string;
  created_at: Date;
  updated_at: Date;
}
```

### 请求接口
```typescript
export interface SceneCreateRequest {
  name: string;
  description: string;
  mode: 'phases' | 'goals' | 'freeform';
  
  // 根据模式包含不同的数据
  phases?: ScenePhaseInput[];
  goals?: SceneGoalInput[];
  freeform?: string;
}

export interface ScenePhaseInput {
  name: string;
  order_index: number;
  key_speeches: string[];
  key_behaviors: SceneKeyBehaviorInput[];
  key_qas: SceneKeyQAInput[];
}

export interface SceneKeyBehaviorInput {
  behavior: string;
  type: 'positive' | 'negative';
}

export interface SceneKeyQAInput {
  question: string;
  answer: string;
}

export interface SceneGoalInput {
  name: string;
  achievement_condition: string;
  order_index: number;
}
```

## 数据验证规则

### 通用验证
- 场景名称：必填，最大100字符
- 场景描述：必填，最大500字符
- 模式：必选，只能是 phases/goals/freeform

### 模式1验证（分环节）
- 至少1个环节
- 每个环节至少1个关键话术或关键行为或关键问答
- 关键行为必须指定正向/负向类型
- 关键问答必须包含问题和答案

### 模式2验证（分目标）
- 至少1个目标
- 每个目标必须有名称和达成条件

### 模式3验证（自由填写）
- 内容不能为空
- 最大2000字符




