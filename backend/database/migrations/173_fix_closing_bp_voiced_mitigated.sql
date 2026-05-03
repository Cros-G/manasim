-- Fix closing behavior principles: also block closing when objections are voiced/mitigated
UPDATE ma_behavior_principles
SET principles_content = replace(
  principles_content,
  '（1）严格遵循"如果还有关注点未提及（**处于 dormant 状态**）、异议未提出（**处于 unvoiced 状态**），你应当**拒绝缔结，并将这些关注点或异议逐个（而不是全部）提出**"的行为原则。',
  '（1）严格遵循以下行为原则：如果还有关注点未提及（**处于 dormant 状态**）、异议未提出（**处于 unvoiced 状态**）、或异议尚未彻底解决（**处于 voiced 或 mitigated 状态**），你应当**拒绝缔结**，并将这些未处理完的关注点或异议**逐个**（而非一次全部）继续跟进推进。'
),
updated_at = datetime('now')
WHERE stage_type = 'closing'
  AND variant = 'classic'
  AND language = 'zh'
  AND is_active = 1;
