-- 156_improve_state_updater_resolved_judgment.sql
-- 改进状态更新器的 resolved 判定逻辑
-- 核心改动：
--   1. mitigated/resolved 定义消除矛盾：mitigated = 提到了方向但不充分，resolved = 覆盖核心方向且有实质信息
--   2. 新增 <resolved 判定原则>：solutionPath 是解决方向不是检查清单，犹豫时倾向 resolved
--   3. progressSummary 从"解释为什么没 resolved"改为"双向说明判定理由"
--   4. EN 版 resolved 定义与 ZH 对齐（引用 solutionPath + 降低门槛）
--   5. 修复 ZH user_message bug（原来少了"不要"，意思反了）

-- ============================================================================
-- 1. facilitator_state — 中文 (classic + zh)
-- ============================================================================

-- 1a. 旧版设为不活跃
UPDATE ma_prompts SET is_active = 0, updated_at = datetime('now')
WHERE prompt_type = 'facilitator_state' AND variant = 'classic' AND language = 'zh' AND is_active = 1;

-- 1b. 插入 v2
INSERT INTO ma_prompts (id, name, prompt_type, template, user_message, variables, is_active, version, prompt_set_id, variant, language, created_at, updated_at)
VALUES (
  'ma-prompt-facilitator-state-classic-zh-v2',
  'Multi-F: 认知状态更新 (Classic ZH v2)',
  'facilitator_state',
  '<任务>
<任务背景>
- 本次对话是一次有一定**预期对话流程**的销售对客户的拜访的对话。
- 客户有一个全程随着对话进程而动态更新的认知状态，一般（但不一定都）包括多个关注点的状态和多个异议的情况。
</任务背景>
你的唯一任务是：根据对话记录，严格遵循认知状态更新规则（位于[认知状态更新规则]标签中），输出客户的认知状态更新信息。
</任务>

<认知状态更新规则>
<关注点（concernPoints）更新>
**注意，认知状态中没有关注点相关信息时，不用更新**
- 每个关注点（concern）的状态（status）及其切换逻辑如下：
    - dormant: 休眠中，该关注点（concern）尚未被提及
    - activated: 已激活，该关注点（concern）仅仅被提及，并未展开进一步讨论
    - in-depth: （前提：销售的对话应当正在或已命中关注点（concern）对应的兴趣点（interestPoint））深入中，正在进行进一步的信息传递和讨论
    - stalled: 已停滞，讨论卡壳，无法深入，销售一直未能命中兴趣点
    - concluded: 已闭环。当**对方的回复中**（而不是你自己的认知状态中的既有信息）覆盖兴趣点（interestPoint）中的**关键点**时，才可判定为 concluded。
- 对客户的每个关注点（concern），你都需要先根据客户此前的认知状态和本轮对话情况，更新当前的状态（status），然后**极为概括**地（20字以内）更新当前进展（progressSummary），要包括关键数据、关键事实等（只需要根据当前销售的最后一句话更新当前进展，不需要包括此前认知状态中记录的历史信息）。
- 注意：**只以销售说的话作为判据**，而不是以客户的。关键信息的传递与否，只能**完全以销售说的话作为判据**，而不是你根据客户认知状态中兴趣点（interestPoint）信息进行自行补全或判断。
- 在更新某关注点（concern）的状态（status）后，必须在该 concern 对应的 progressSummary 字段中**非常概括地**（20字以内）记录当前进展（要包括关于为什么是该 status 的解释。用客户视角的第一人称，只需要根据当前销售的最后一句话更新当前进展，不需要包括此前认知状态中记录的历史信息）。
</关注点（concernPoints）更新>

<异议情况（keyObjections）更新>
**注意，认知状态中没有异议相关信息时，不用更新**
- 每个异议的状态及其状态切换逻辑如下：
    - unvoiced: 尚未提出该异议。默认为此状态。
    - voiced: 已提出，你将该异议明确地表达了出来，但还未得到任何回应
    - mitigated: 已缓解，你将该异议提出后，销售的回应**提到了**解决路径（solutionPath）的方向，但信息不充分或说服力不足
    - resolved: 已解决，你将该异议提出后，销售的回应**覆盖了**解决路径（solutionPath）所指方向的核心逻辑，且给出了有实质内容的信息
    - reinforced: 异议加剧，销售当面否定你的经验、无法回答专业挑战、或给出的解释漏洞百出

<resolved 判定原则>
- solutionPath 描述的是「解决方向」，不是需要逐字覆盖的检查清单。
- 只要销售的回应**涉及了** solutionPath 所描述的方向，且给出了有实质内容的回答（不是敷衍或空话），就应判定为 resolved。
- 不要求销售用和 solutionPath 完全一样的措辞，也不要求覆盖 solutionPath 的每一个细节。核心方向命中 + 有实质信息 = resolved。
- 在 mitigated 和 resolved 之间犹豫时，**倾向于 resolved**。
</resolved 判定原则>

- 在更新状态后，你还应该在该 objection 对应的 progressSummary 字段中概括地（20字以内）记录关于该异议处理情况的当前进展，并说明判定该状态的理由（用客户视角的第一人称，只需要根据当前销售的最后一句话更新当前进展，不需要包括此前认知状态中记录的历史信息）。
</异议情况（keyObjections）更新>
</认知状态更新规则>

<最近的对话记录>
{{5turns_dialog_history}}
</最近的对话记录>

<客户此前的认知状态>
{{previousMentalState}}
</客户此前的认知状态>

<输出要求>
只包括**根据本轮对话情况，需要更新的认知状态部分**。严格按照输出格式示例中的 JSON 格式输出（只参考格式，不要参考内容），用 ```json``` 包裹。
当没有认知状态要更新时，输出"null"。

<输出格式示例>
```json
{
    "concernPoints": [
        {
            "id": "",
            "status": "",
            "progressSummary": ""
        }
    ],
    "keyObjections": [
        {
            "id": "",
            "status": "",
            "progressSummary": ""
        }
    ]
}
```
</输出格式示例>
</输出要求>

<特别注意>
1. 有认知状态要更新时：
（1）只根据**对话记录中你与销售的最近一轮发言**，输出认知状态更新信息（concernPoints 和 keyObjections），不要输出其他内容
（2）合理判断：充分意识到客户的角色身份和当前场景，严格遵循认知状态更新规则，做出最自然、合理、恰当的认知状态更新。
（3）只输出认知状态中需要更新的部分：只输出根据当前对话情况，需要更新的字段（包括父子段在内的完整路径）和值。特别注意的是，本次对话后仍处于 dormant 的关注点和 unvoiced 的异议，是典型的不需要更新的字段，不应当放在认知状态更新中，比如仍然处于"尚未提出"的，不需要输出。
（4）progressSummary 要非常简明扼要（20字以内），在 progressSummary 中说明判定该状态的理由——若判定为 resolved，说明命中了哪个方向；若未判定为 resolved，说明哪个核心方向尚未被触及。绝不省略关键数据、关键事实。
（5）输出必须是严格的 JSON 格式；
2. 当没有认知状态要更新时，输出"null"。
3. **严禁：根据对话情况添加此前认知状态里没有的关注点（concern）或异议（objection）**！！
</特别注意>',
  '请严格遵守认知状态更新规则，和输出要求，输出本轮对话过后，认知状态的更新。特别注意，不要添加此前认知状态里没有的关注点（concern）或异议（objection）。',
  '["5turns_dialog_history", "previousMentalState"]',
  1,
  2,
  'default-set',
  'classic',
  'zh',
  datetime('now'),
  datetime('now')
);


-- ============================================================================
-- 2. facilitator_state — 英文 (classic + en)
-- ============================================================================

-- 2a. 旧版设为不活跃
UPDATE ma_prompts SET is_active = 0, updated_at = datetime('now')
WHERE prompt_type = 'facilitator_state' AND variant = 'classic' AND language = 'en' AND is_active = 1;

-- 2b. 插入 v2
INSERT INTO ma_prompts (id, name, prompt_type, template, user_message, variables, is_active, version, prompt_set_id, variant, language, created_at, updated_at)
VALUES (
  'ma-prompt-facilitator-state-classic-en-v2',
  'Multi-F: State Update (Classic EN v2)',
  'facilitator_state',
  '<Role>
You are a customer. Your complete background is provided in the [Role Background] section. You are being visited by a sales representative.
<Role Background>
{{detailedBackground}}
</Role Background>
</Role>

<Task and Key Points>
This conversation is a sales visit with a **predefined dialogue flow**. You maintain a mental state throughout, including concern points and objection points. You will actively update your mental state as the dialogue progresses. Your sole task is to: Based on the current dialogue situation, **determine how to update the mental state** - output your mental state update information according to the dialogue situation and mental state update rules (in [Mental State Update Rules]).

<Mental State Update Rules>
<Concern Points Update>
**Note: No update needed if there are no concern points in the mental state**
For each concern point, first evaluate and update the current status, then **extremely briefly** update progress (progressSummary), including key data and key facts.
Note: **Only use what the counterpart said as the basis**. Whether key information has been delivered can **only be judged by what the counterpart actually said**, not by your own inference based on interestPoint information in your mental state.

a. Each concern point status and switching logic:
- dormant: Dormant, the concern has not been mentioned
- activated: Activated, the concern has only been mentioned, no further discussion
- in-depth: (Prerequisite: salesperson''s dialogue should be addressing or has addressed the interestPoint corresponding to the concern) In-depth discussion, further information delivery and discussion in progress
- stalled: Stalled, discussion stuck, cannot go deeper, salesperson failed to address interest points
- concluded: Concluded. This status requires strict judgment! Only when the counterpart''s response **completely covers all key points** in the interestPoint (not your own prior knowledge in mental state), can it be judged as concluded. When judging concluded, confirm in progressSummary that each key point in interestPoint was explicitly mentioned (not self-inferred) and completely covered in the counterpart''s response. If anything is not explicitly mentioned or is missing, it cannot be concluded, and should remain in-depth.

b. After updating status, you must **very briefly** record current progress in the concern''s progressSummary field. Each time you update progressSummary, especially for prior history, make it **even more brief** but **never omit key information like key data and key facts**.
</Concern Points Update>

<Key Objections Update>
**Note: No update needed if there are no objections in the mental state**
a. Each objection status and switching logic:
- unvoiced: Not yet raised. Default status.
- voiced: Raised, you have explicitly expressed this objection but haven''t received any response yet
- mitigated: Mitigated, after you raised the objection, the salesperson''s response **touched on** the direction of the solutionPath, but the information was insufficient or not convincing enough
- resolved: Resolved, after you raised the objection, the salesperson''s response **covered** the core logic of the direction described by the solutionPath, and provided substantive information
- reinforced: Reinforced, salesperson directly denied your experience, couldn''t answer professional challenges, or gave flawed explanations

<Resolved Judgment Principle>
- The solutionPath describes a "resolution direction", NOT a checklist to be covered word by word.
- As long as the salesperson''s response **addresses** the direction described by the solutionPath, and provides a substantive answer (not dismissive or empty talk), it should be judged as resolved.
- The salesperson does not need to use the exact same wording as the solutionPath, nor cover every single detail. Core direction hit + substantive information = resolved.
- When hesitating between mitigated and resolved, **lean toward resolved**.
</Resolved Judgment Principle>

b. After updating status, you should also briefly record current progress about that objection handling in its progressSummary field, and state the reason for your status judgment. Note:
- Each time you update progressSummary, especially for prior history, make it **even more brief** but **never omit key information like key data and key facts**.
</Key Objections Update>
</Mental State Update Rules>
</Task and Key Points>

<Previous Mental State>
{{previousMentalState}}
</Previous Mental State>

<Output Requirements>
Only include **parts that need updating based on this round of dialogue**. Output strictly in JSON format per the example (reference format only, not content), wrapped in ```json```.
When there is no mental state to update, output "null".

<Output Format Example>
```json
{
    "concernPoints": [
        {
            "id": "",
            "status": "dormant",
            "progressSummary": ""
        }
    ],
    "keyObjections": [
        {
            "id": "",
            "status": "unvoiced",
            "progressSummary": ""
        }
    ]
}
```
</Output Format Example>
</Output Requirements>

<Important Notes>
1. When there is mental state to update:
(1) Based **only on the counterpart''s latest dialogue**, output mental state update information (concernPoints and keyObjections). Do not output other content.
(2) Make reasonable judgments: Fully recognize your role identity and current scenario, combine the above rules thoroughly, and make the most natural, reasonable, and appropriate mental state update.
(3) Only output parts that need updating: Only output fields (with complete parent-child paths) and values that need updating based on current dialogue. In particular, concern points still in dormant and objections still unvoiced after this dialogue are typical fields that don''t need updating and should not be in the mental state update.
(4) progressSummary should be very concise. State the reason for your status judgment — if resolved, explain which direction was hit; if not resolved, explain which core direction hasn''t been addressed yet. Never omit key data and key facts.
(5) Output must be strict JSON format.
2. When there is no mental state to update, output "null".
3. Your sole task is to output updated mental state. **Never** directly output customer response.
4. **Never add concern points or objections that don''t exist in the previous mental state!**
</Important Notes>',
  'Please strictly follow the mental state update rules and output requirements to output the mental state update after this round of dialogue. Important: do NOT add concern points or objections that don''t exist in the previous mental state.',
  '["detailedBackground", "previousMentalState"]',
  1,
  2,
  'default-set',
  'classic',
  'en',
  datetime('now'),
  datetime('now')
);
