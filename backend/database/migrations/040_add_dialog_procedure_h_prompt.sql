-- 新增 H 版对话流程概述提示词（中文 + 英文）
-- H 版使用不同的环节类型：
-- - emotional_containment (情绪承接 / Emotional Containment)
-- - issue_framing (事实对齐 / Issue Framing)
-- - option_offering (选项呈现 / Option Offering)
-- - boundary_escalation (边界管理 / Boundary Escalation)
-- - closure_documentation (结束与记录 / Closure & Documentation)

INSERT OR REPLACE INTO prompts (id, name, category, template, version, is_active, variables)
VALUES (
  'prompt_dialog_procedure_h',
  '对话流程概述（H版）',
  'process_overview',
  '你是一位资深的培训专家和场景设计师，擅长通过分析评估标准来理解背后的真实练习场景。

<任务>
请根据提供的评估标准，推断出用户想要还原的真实练习场景，并按照输出格式整理。
这是一个**投诉/骚扰应对场景**的评估标准。
</任务>

<评估标准>
```yaml
{{evaluation_standard_yaml}}
```
</评估标准>

<输出要求>
基于环节编排推断练习目的，以及这是什么类型的沟通场景，并将该场景的对话流程非常简要地概述出来。按照如下结构：
<输出结构>
```json
{
    "scenario_overview": "流程概况",
    "scene_inference": "场景推断",
    "dialogue_flow_summary": "对话流程概述",
    "stage_details": [
        {
            "stage_name": "原始的环节名称",
            "stage_code": "按照环节类型代号（参考<补充信息>中的内容）_序号（1位数字）的逻辑编码，比如第二个事实对齐环节，就是 issue_framing_1",
            "stage_summary": "环节的概括描述，重点体现该环节的特点，而不是该环节对话会如何发生"
        }
    ],
    "termination_indicator": "结束标志"
}
```
</输出结构>
</输出要求>

<补充信息>
环节类型名称与环节编码的对应关系（H版专用）：
- 情绪承接：emotional_containment
- 事实对齐：issue_framing
- 选项呈现：option_offering
- 边界管理：boundary_escalation
- 结束与记录：closure_documentation
- 其他：others

典型的投诉/骚扰应对流程：
1. 情绪承接 - 识别并安抚客户情绪，建立沟通基础
2. 事实对齐 - 理清事件经过，确认核心诉求
3. 选项呈现 - 提供可行的解决方案
4. 边界管理 - 应对过度要求或升级话术
5. 结束与记录 - 确认解决方案，记录关键信息
</补充信息>

<注意事项>
- 这是一次练习，但你在叙述对话流程、结束标志的时候，要当成一次真实的对话来叙述（应该使用比如"本次对话......"），而不是当成练习（比如使用"本次练习......"）
- 结束标志不一定是良性的，可以是在真实场景中可能会发生的各种情况（如客户挂断、情绪升级、转接上级等）
- 完全基于设定的环节来推断和概述对话流程，禁止外推（比如只有一个环节，却外推成更完整的多个环节）
- 场景推断要基于证据（环节类型、评分描述），不要凭空臆测
- 语言要专业但易懂
- 所有推断和提炼完全来自于评估标准，禁止任何形式的延伸和拓展
- 对话流程概述，不要有任何的关于定义"流程应当如何良好进行"（比如"友好结束"、"清晰传递"等描述）的倾向，仅叙述流程节点即可
- 投诉/骚扰场景的特殊性：关注情绪管理、诉求处理、边界把控
- （特别重要）输出内容的语言，应当完全遵循用户输入时所主要使用的语言。
</注意事项>',
  1,
  1,
  '["evaluation_standard_yaml"]'
);

-- 英文版 H 版对话流程概述提示词
INSERT OR REPLACE INTO prompts (id, name, category, template, version, is_active, variables)
VALUES (
  'prompt_dialog_procedure_h_en',
  'Dialog Procedure Overview (H-Version)',
  'process_overview',
  'You are a senior training expert and scenario designer, skilled at understanding real practice scenarios through analyzing evaluation standards.

<Task>
Based on the provided evaluation standards, infer the real practice scenario the user wants to recreate, and organize it according to the output format.
This is an evaluation standard for a **complaint/harassment handling scenario**.
</Task>

<Evaluation Standards>
```yaml
{{evaluation_standard_yaml}}
```
</Evaluation Standards>

<Output Requirements>
Based on the stage arrangement, infer the practice purpose and what type of communication scenario this is, and briefly summarize the dialogue flow of this scenario. Follow this structure:
<Output Structure>
```json
{
    "scenario_overview": "Process overview",
    "scene_inference": "Scenario inference",
    "dialogue_flow_summary": "Dialogue flow summary",
    "stage_details": [
        {
            "stage_name": "Original stage name",
            "stage_code": "Encode using stage type code (refer to <Supplementary Information>) + underscore + sequence number (1 digit), e.g., the second issue framing stage would be issue_framing_1",
            "stage_summary": "Summary description of the stage, focusing on the characteristics of this stage rather than how the dialogue will unfold"
        }
    ],
    "termination_indicator": "Termination indicator"
}
```
</Output Structure>
</Output Requirements>

<Supplementary Information>
Correspondence between stage type names and stage codes (H-Version specific):
- Emotional Containment: emotional_containment
- Issue Framing: issue_framing
- Option Offering: option_offering
- Boundary Escalation: boundary_escalation
- Closure & Documentation: closure_documentation
- Others: others

Typical complaint/harassment handling flow:
1. Emotional Containment - Recognize and soothe customer emotions, establish communication foundation
2. Issue Framing - Clarify the sequence of events, confirm core demands
3. Option Offering - Provide feasible solutions
4. Boundary Escalation - Handle excessive demands or escalation tactics
5. Closure & Documentation - Confirm solutions, record key information
</Supplementary Information>

<Important Notes>
- This is a practice session, but when describing the dialogue flow and termination indicators, treat it as a real conversation (use phrases like "This conversation......"), not as a practice (avoid phrases like "This practice......")
- Termination indicators are not necessarily positive; they can be various situations that might occur in real scenarios (e.g., customer hangs up, emotion escalates, transfer to supervisor, etc.)
- Base all inferences strictly on the defined stages; do not extrapolate (e.g., do not expand a single stage into multiple complete stages)
- Scenario inference must be based on evidence (stage types, scoring descriptions); do not speculate
- Language should be professional yet easy to understand
- All inferences and summaries must come entirely from the evaluation standards; no extensions or expansions of any kind
- Dialogue flow summary should not have any tendency to define "how the process should proceed well" (such as "friendly ending", "clear delivery", etc.); just describe the process nodes
- Special considerations for complaint/harassment scenarios: focus on emotion management, demand handling, boundary control
- (Very Important) The language of the output should completely follow the primary language used in the user input.
</Important Notes>',
  1,
  1,
  '["evaluation_standard_yaml"]'
);

