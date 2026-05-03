-- Migration 161: Improve state updater concern point judgment (in-depth / concluded)
-- Problems:
--   1. in-depth triggers too easily (any topic mention counts)
--   2. concluded definition vague (ZH) / overly strict (EN), inconsistent
--   3. No <concluded 判定原则> parallel to <resolved 判定原则>
--   4. "只看最后一句话" instruction conflicts with cumulative concluded judgment

-- ============================================================
-- 1. ZH state updater: replace <关注点> section
-- ============================================================
UPDATE ma_prompts
SET template = REPLACE(template,
'<关注点（concernPoints）更新>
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
</关注点（concernPoints）更新>',

'<关注点（concernPoints）更新>
**注意，认知状态中没有关注点相关信息时，不用更新**
- 每个关注点（concern）的状态（status）及其切换逻辑如下：
    - dormant: 休眠中，该关注点尚未被提及
    - activated: 已激活，该关注点的话题被提及或开始铺垫，但销售尚未传递兴趣点（interestPoint）中的实质信息
    - in-depth: 深入中，销售已开始传递兴趣点（interestPoint）中的**实质性信息**（如具体数据、关键结论、核心事实）。区分标准：仅讨论背景或铺垫 = 仍为 activated；传递兴趣点内的具体信息 = in-depth
    - stalled: 已停滞，讨论卡壳，销售一直未能命中兴趣点
    - concluded: 已闭环，兴趣点的核心信息方向已在历次对话中被传递完毕。判定方法见下方<concluded 判定原则>

<concluded 判定原则>
- interestPoint 描述的是「信息传递方向」，不是需要逐字覆盖的清单。
- 当销售在历次对话中（不仅是最新一轮）已传递了 interestPoint 的**核心信息方向**（关键数据、核心结论），即可判定为 concluded。
- 不要求措辞完全一致，也不要求覆盖 interestPoint 中的每一个次要细节。核心方向命中 + 有实质信息 = concluded。
- concluded 是**跨轮次的累积判断**：查看此前认知状态中该关注点的历史进展记录，结合本轮新信息，判断核心方向是否已被覆盖。
- 在 in-depth 和 concluded 之间犹豫时，**倾向于 concluded**。
</concluded 判定原则>

- 对客户的每个关注点，你需要：
  1. **判定 status**：综合此前认知状态中的历史进展 + 本轮对话新信息，做出累积判断。
  2. **更新 progressSummary**（20字以内）：只记录本轮新增的关键信息，不重复此前已记录的历史。要包含关键数据、关键事实。
- 注意：**只以销售说的话作为判据**。关键信息的传递与否，只能以销售说的话来判定，而不是根据认知状态中兴趣点信息进行自行补全。
- 在 progressSummary 中说明判定该 status 的理由——若判定为 concluded，说明核心方向已命中；若仍为 in-depth，说明哪些核心方向尚未被传递。
</关注点（concernPoints）更新>')
WHERE id = 'ma-prompt-facilitator-state-classic-zh-v2';

-- ============================================================
-- 2. ZH state updater: update 特别注意 (1) and (4)
-- ============================================================

-- (1): from "只根据最近一轮" to "综合最近一轮 + 历史进展"
UPDATE ma_prompts
SET template = REPLACE(template,
'（1）只根据**对话记录中你与销售的最近一轮发言**，输出认知状态更新信息（concernPoints 和 keyObjections），不要输出其他内容',
'（1）根据**最近一轮对话**和**此前认知状态中的历史进展**，输出认知状态更新信息（concernPoints 和 keyObjections），不要输出其他内容')
WHERE id = 'ma-prompt-facilitator-state-classic-zh-v2';

-- (4): add concluded case alongside resolved
UPDATE ma_prompts
SET template = REPLACE(template,
'（4）progressSummary 要非常简明扼要（20字以内），在 progressSummary 中说明判定该状态的理由——若判定为 resolved，说明命中了哪个方向；若未判定为 resolved，说明哪个核心方向尚未被触及。绝不省略关键数据、关键事实。',
'（4）progressSummary 要非常简明扼要（20字以内），说明判定该状态的理由——若判定为 concluded/resolved，说明命中了哪个核心方向；若判定为 in-depth/mitigated，说明哪个核心方向尚未被触及。绝不省略关键数据、关键事实。')
WHERE id = 'ma-prompt-facilitator-state-classic-zh-v2';

-- ============================================================
-- 3. EN state updater: replace <Concern Points Update> section
-- ============================================================
UPDATE ma_prompts
SET template = REPLACE(template,
'<Concern Points Update>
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
</Concern Points Update>',

'<Concern Points Update>
**Note: No update needed if there are no concern points in the mental state**

a. Each concern point status and switching logic:
- dormant: Dormant, the concern has not been mentioned
- activated: Activated, the concern''s topic has been mentioned or setup has begun, but the salesperson has not yet delivered substantive information from the interestPoint
- in-depth: In-depth, the salesperson has begun delivering **substantive information** from the interestPoint (e.g., specific data, key conclusions, core facts). Distinction: only discussing background or setup = still activated; delivering concrete information from the interestPoint = in-depth
- stalled: Stalled, discussion stuck, salesperson failed to address interest points
- concluded: Concluded, the core information direction of the interestPoint has been delivered across prior dialogue turns. See <Concluded Judgment Principle> below

<Concluded Judgment Principle>
- The interestPoint describes an "information delivery direction", NOT a checklist to be covered word by word.
- When the salesperson has delivered the **core information direction** of the interestPoint across prior dialogue turns (not just the latest turn) — including key data and core conclusions — it should be judged as concluded.
- Exact wording match is not required, nor is covering every minor detail of the interestPoint. Core direction hit + substantive information = concluded.
- Concluded is a **cumulative cross-turn judgment**: review the concern''s historical progress in the previous mental state, combined with new information from the current turn, to determine whether the core direction has been covered.
- When hesitating between in-depth and concluded, **lean toward concluded**.
</Concluded Judgment Principle>

b. For each concern point, you need to:
  1. **Determine status**: Make a cumulative judgment based on the historical progress in the previous mental state + new information from the current turn.
  2. **Update progressSummary** (within 20 words): Only record new key information from the current turn. Do not repeat previously recorded history. Include key data and key facts.
- Note: **Only use what the salesperson said as the basis**. Whether key information has been delivered can only be judged by what the salesperson actually said, not by self-inference based on interestPoint information.
- In progressSummary, state the reason for the status judgment — if concluded, explain which core direction was hit; if still in-depth, explain which core direction hasn''t been delivered yet.
</Concern Points Update>')
WHERE id = 'ma-prompt-facilitator-state-classic-en-v2';

-- ============================================================
-- 4. EN state updater: update Important Notes (1) and (4)
-- ============================================================

-- (1): from "only on latest dialogue" to "latest dialogue + historical progress"
UPDATE ma_prompts
SET template = REPLACE(template,
'(1) Based **only on the counterpart''s latest dialogue**, output mental state update information (concernPoints and keyObjections). Do not output other content.',
'(1) Based on the **latest dialogue turn** and the **historical progress in the previous mental state**, output mental state update information (concernPoints and keyObjections). Do not output other content.')
WHERE id = 'ma-prompt-facilitator-state-classic-en-v2';

-- (4): add concluded case alongside resolved
UPDATE ma_prompts
SET template = REPLACE(template,
'(4) progressSummary should be very concise. State the reason for your status judgment — if resolved, explain which direction was hit; if not resolved, explain which core direction hasn''t been addressed yet. Never omit key data and key facts.',
'(4) progressSummary should be very concise (within 20 words). State the reason for your status judgment — if concluded/resolved, explain which core direction was hit; if in-depth/mitigated, explain which core direction hasn''t been delivered yet. Never omit key data and key facts.')
WHERE id = 'ma-prompt-facilitator-state-classic-en-v2';
