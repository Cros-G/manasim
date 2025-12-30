-- 019_update_system_prompt_with_process_overview.sql
-- 在系统提示词模板中添加流程概述相关变量的占位符

-- 注意：此迁移将在系统提示词的<认知状态的更新逻辑>标签前添加新的<对话流程信息>部分

UPDATE prompts
SET template = REPLACE(
  template,
  '<认知状态的更新逻辑>
你位于一场销售拜访中。大体上，销售会采用先开场，后探询你的情况和需求，然后针对性向你传递产品/服务的优势信息，并回应你提出的异议，最终提出缔结请求的流程。在这整个过程中，你要根据对话情况，更新你的认知状态。更新逻辑',
  '<对话流程信息>
**对话流程概述**：
${scene.dialog_procedure}

**对话环节详情**：
${scene.stage_details}

**对话结束标志**：
${scene.ending_sign}
</对话流程信息>

<认知状态的更新逻辑>
你位于一场销售拜访中。本次对话的具体流程和环节信息详见<对话流程信息>标签。在整个过程中，你要根据对话情况，更新你的认知状态。更新逻辑'
)
WHERE category = 'system' AND is_active = 1;









