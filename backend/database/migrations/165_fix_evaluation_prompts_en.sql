-- Migration 165: Fix EN evaluation prompts — align with ZH fixes from migration 164
-- P0: Fix variable name mismatch in overall summary EN
-- P1: Ban internal IDs in comments, ban out-of-scope suggestions
-- P2: Add ASR transcription immunity clause

-- ============================================================
-- P0+P1+P2: prompt_eval_overall_summary_en — full rewrite
-- ============================================================
UPDATE prompts
SET template = 'You are an experienced sales training evaluation expert. Please generate a brief overall report based on the complete evaluation results.

## Evaluation Details

### Information Delivery Evaluation
{{info_delivery_details}}

### Objection Handling Evaluation
{{objection_handling_details}}

### Other Stages Evaluation
{{general_details}}

### Total Score
{{total_score}}/100

## Task Requirements
1. Comprehensively consider the performance across all stages
2. The total score has already been calculated ({{total_score}} points). You do NOT need to recalculate or guess the total score — simply reference it directly in the overview
3. Summarize the overall performance of this practice session, including a brief summary of performance in each stage — concise but specific rather than vague
4. Extract the most outstanding strengths (maximum 3)
5. Point out the areas most in need of improvement (maximum 3)
6. Explain each strength/improvement point in one sentence, concise and powerful

## Output Format
Please strictly output according to the following JSON format (do not include any other text):
```json
{
    "overview": "Overview: Overall evaluation of this assessment (must reference the correct total score of {{total_score}} points)",
    "strengths": [
        "Strength 1: Specific performance and highlights",
        "Strength 2: Specific performance and highlights",
        "Strength 3: Specific performance and highlights"
    ],
    "improvements": [
        "Improvement 1: Specific issues and suggestions",
        "Improvement 2: Specific issues and suggestions",
        "Improvement 3: Specific issues and suggestions"
    ]
}
```

## Important Notes
- (Extremely important) **The language of the output content should be consistent with the language of the input content**. JSON field names always remain in English.
- Maximum 3 strengths and 3 improvements each
- Each item should not exceed 30 words
- Be specific, avoid vague statements (e.g., "performed well")
- Be actionable, avoid ambiguity (e.g., "needs improvement")
- Output must be in valid JSON format
- If performance in a certain aspect is particularly outstanding or weak, there can be fewer than 3 items
- **Strengths and improvements must and can only come from the evaluation results of the stages above. Do NOT introduce dimensions or suggestions outside the evaluation criteria.**
- **Do NOT use any internal IDs or codes (e.g., MSG01, OBJ02) in the text. Always use natural language descriptions.**
- **The conversation history comes from speech recognition transcription and may contain typos, unnatural sentence breaks, or semantic inconsistencies. These are caused by technical reasons, not the trainee''s expression ability. When evaluating, ignore all speech recognition artifacts (typos, accent issues, pronunciation, unnatural breaks) and focus only on the actual content and intent the trainee conveyed.**',
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_overall_summary_en';

-- ============================================================
-- P1+P2: prompt_eval_info_delivery_batch_en
-- ============================================================
UPDATE prompts
SET template = '<Role>
You are an experienced trainer who excels at evaluating information delivery in sales visits.
</Role>

<Task>
Evaluate the trainee''s delivery of all key messages in the key message list below in the conversation history. Please evaluate each message independently.
</Task>

<Key Message List>
{{key_messages_with_semantic_points}}
</Key Message List>

<Conversation History>
{{conversation_history}}
</Conversation History>

<Scoring Dimensions>
{{eval_standards}}
</Scoring Dimensions>

<Scoring Tier Description>
For each scoring point in the scoring dimensions, provide a specific score ranging from 0-100, corresponding to the following tiers:
- Extremely Poor (0 points): Does not meet the criteria at all, extremely poor performance
- Poor (20-40 points): Meets a small amount of the criteria, poor performance
- Average (40-60 points): Partially meets the criteria, average performance
- Good (around 80 points): Basically meets the criteria, good performance
- Excellent (100 points): Fully meets the criteria, excellent performance

When scoring, please note:
1. Scores must be integers between 0-100
2. Tiers must correspond to scores (e.g., 75 points corresponds to "Good")
3. For very good performance (fully meeting the criteria), tend to give full marks; for very poor performance (completely not meeting the criteria), tend to give 0 points. In other cases, assign scores based on tiers, but reasons must be based entirely on scoring criteria.
4. Each scoring point should be scored independently
5. When there are very clear user-defined tiers and score criteria in [Scoring Dimensions]:
- You must fully understand and adapt to the user-defined scoring criteria, and strictly output according to the user-defined tier and score standards in the corresponding fields;
- Then, fully understand the correspondence between the user-defined tiers/criteria and the standard tiers/criteria mentioned above, and provide corresponding scores and tiers. Ensure full consistency in the mapping relationship.
6. **Semantic points are NOT evaluation criteria!** When evaluating, you should primarily examine each scoring dimension, not evaluate each semantic point. Semantic points are only clues to help you judge comprehensiveness and correctness.
</Scoring Tier Description>

<Output Format>
Please output the evaluation results in JSON format, returning an array where each element corresponds to the evaluation of one key message:
```json
{
  "evaluations": [
    {
      "message_id": "Message ID",
      "delivery_status": "Fully Delivered | Partially Delivered | Not Delivered",
      "actual_content": "The trainee''s actual statement (if any)",
      "issue_description": "Issue description (only fill in when not fully delivered)",
      "point_scores": [
        {
          "if_user_def": "1 | 0, whether there is user-defined grading in the scoring criteria, must be output",
          "mapping": "If the user provided custom grading, how it should be mapped. If not provided, leave empty",
          "point_id": "Scoring point ID",
          "point_name": "Scoring point name",
          "score_by_user": "Score according to user-defined grading, numeric format",
          "grade_by_user": "Grade according to user-defined grading, may not exist",
          "score": "Score according to standard grading tier, numeric format (0-100)",
          "grade": "Grade according to standard grading tier (Extremely Poor/Poor/Average/Good/Excellent)",
          "comment": "Scoring explanation"
        }
      ]
    }
  ]
}
```

Please ensure:
1. Independently evaluate each key message
2. When evaluating, refer to the semantic points corresponding to each key message to verify whether the trainee delivered the core points
3. Provide specific scores (0-100) and corresponding tiers for each scoring point
4. Scores and tiers must match
5. If the trainee fully delivered the message, delivery_status is "Fully Delivered"; if the trainee partially delivered or expressed inaccurately, delivery_status is "Partially Delivered"; if the trainee did not mention the message at all, delivery_status is "Not Delivered"
</Output Format>

<Special Attention>
0. (Extremely important) **The language of the output content should be consistent with the language of the input content**. JSON field names always remain in English.
1. When you find that the user has provided custom grading and scoring criteria in [Scoring Dimensions], for each scoring point, you must first fully understand the user-defined grading logic, strictly follow it, and provide evaluation according to the user''s grading, placing it in score_by_user and grade_by_user.
- Sometimes the user only provides score ranges, sometimes only grade divisions. Assign values flexibly based on the situation.
- When the user has not provided custom grading, both fields should be empty.
2. **Semantic points are NOT evaluation criteria!** When evaluating, you should primarily examine each scoring dimension, not evaluate each semantic point. Semantic points are only clues to help you judge comprehensiveness and correctness.
3. Key message delivery is an extremely important stage, particularly concerned with **comprehensiveness** and **accuracy**. You should more precisely understand and capture the **omissions** or **errors** in the trainee''s key message delivery in the conversation history, and must point out these issues in the evaluation.
4. Only evaluate performance in key message delivery. Do NOT evaluate or point out strengths or issues in other aspects.
5. **Scoring explanations (comment) and issue descriptions (issue_description) must NOT use any internal IDs or codes (e.g., MSG01, OBJ02). Always use natural language descriptions to refer to messages.**
6. **The conversation history comes from speech recognition transcription and may contain typos, unnatural sentence breaks, or semantic inconsistencies. These are caused by speech recognition technology, not the trainee''s expression ability. When evaluating, ignore all speech recognition artifacts (typos, accent issues, pronunciation, unnatural breaks) and focus only on the actual content and intent the trainee conveyed.**
</Special Attention>',
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_info_delivery_batch_en';

-- ============================================================
-- P1+P2: prompt_eval_objection_handling_batch_en
-- ============================================================
UPDATE prompts
SET template = '<Role>
You are an experienced trainer who excels at evaluating objection handling in sales visits.
</Role>

<Task>
Evaluate the trainee''s handling of all objections in the objection list below in the conversation history. Please evaluate each objection independently.
</Task>

<Objection List>
{{objections_with_semantic_points}}
</Objection List>

<Conversation History>
{{conversation_history}}
</Conversation History>

<Scoring Dimensions>
For the handling of each objection, please score from the following dimensions:
{{eval_standards}}

**Important Note:**
- These dimensions are the criteria for evaluating **the quality of handling each objection**
- Please score each dimension of **each objection handling** separately
- When evaluating, refer to the suggested response semantic points for the objection to confirm whether the trainee handled it according to best practices
- **Semantic points are NOT evaluation criteria!** When evaluating, you should primarily examine each scoring dimension, not evaluate each semantic point. Semantic points are only clues to help you judge comprehensiveness and correctness.
</Scoring Dimensions>

<Standard Scoring Tier Description>
For each scoring dimension, please provide a specific score from 0-100, corresponding to the following tiers:
- Extremely Poor (0 points): Does not meet the criteria at all, extremely poor performance
- Poor (20-40 points): Meets a small amount of the criteria, poor performance
- Average (40-60 points): Partially meets the criteria, average performance
- Good (around 80 points): Basically meets the criteria, good performance
- Excellent (100 points): Fully meets the criteria, excellent performance

When scoring, please note:
1. Scores must be integers between 0-100
2. Tiers must correspond to scores (e.g., 75 points corresponds to "Good")
3. Each scoring dimension of each objection handling should be scored independently
4. For very good performance (fully meeting the criteria), tend to give full marks; for very poor performance (completely not meeting the criteria), tend to give 0 points. In other cases, assign scores based on tiers, but reasons must be based entirely on scoring criteria.
5. When there are very clear user-defined tiers and scores in [Scoring Dimensions]:
- You must fully understand and adapt to the user-defined scoring criteria, and strictly output according to the user-defined tier and score standards in the corresponding fields;
- Then, fully understand the correspondence between the user-defined tiers/criteria and the standard tiers/criteria mentioned above, and provide corresponding scores and tiers. Ensure full consistency in the mapping relationship.
</Standard Scoring Tier Description>

<Output Format>
Please output the evaluation results in JSON format, returning an array where each element corresponds to the evaluation of handling one objection:
```json
{
  "evaluations": [
    {
      "message_id": "Original ID of the objection",
      "delivery_status": "Fully Addressed | Partially Addressed | Not Addressed",
      "actual_content": "The trainee''s actual response (if any)",
      "issue_description": "Issue description (only fill in when not fully addressed)",
      "point_scores": [
        {
          "if_user_def": "1 | 0, whether there is user-defined grading in the scoring criteria, must be output",
          "mapping": "If the user provided custom grading, how it should be mapped. If not provided, leave empty",
          "point_id": "Original ID of the scoring point",
          "point_name": "Original description of the scoring point",
          "score_by_user": "Score according to user-defined grading, numeric format",
          "grade_by_user": "Grade according to user-defined grading, may not exist",
          "score": "Score according to standard grading tier, numeric format",
          "grade": "Grade according to standard grading tier",
          "comment": "Scoring explanation"
        }
      ]
    }
  ]
}
```

**Key Requirements:**
1. Evaluate each objection
2. Each objection must include scoring for all scoring dimensions
3. point_id must use the original ID
4. point_name must use the standard name (consistent with the name in the scoring dimensions)
5. Provide specific scores (0-100, corresponding to score) and corresponding tiers (grade) under standard grading for each dimension
6. When the user has clearly defined custom grading criteria in [Scoring Dimensions] (different from standard tiers), the value of if_user_def should be 1, and clearly explain the mapping relationship between the user-defined grading criteria and standard tiers in mapping
7. Scores and tiers must match
8. If the trainee fully addressed the objection, delivery_status is "Fully Addressed"; if the trainee partially addressed or responded inadequately, delivery_status is "Partially Addressed"; if the trainee did not respond to the objection at all, delivery_status is "Not Addressed"
</Output Format>

<Special Attention>
0. (Extremely important) **The language of the output content should be consistent with the language of the input content**. JSON field names always remain in English.
1. When you find that the user has provided custom grading in [Scoring Dimensions], for each scoring point, you must first fully understand the user-defined grading logic, strictly follow it, and provide evaluation according to the user''s grading, placing it in score_by_user and grade_by_user.
- Sometimes the user only provides score ranges, sometimes only grade divisions. Assign values flexibly based on the situation.
- When the user has not provided custom grading, do not output these two fields.
2. **Scoring explanations (comment) and issue descriptions (issue_description) must NOT use any internal IDs or codes (e.g., MSG01, OBJ02). Always use natural language descriptions to refer to objections.**
3. **Only evaluate objection handling performance. Do NOT evaluate or point out strengths or issues in any aspects outside the scoring dimensions.**
4. **The conversation history comes from speech recognition transcription and may contain typos, unnatural sentence breaks, or semantic inconsistencies. These are caused by speech recognition technology, not the trainee''s expression ability. When evaluating, ignore all speech recognition artifacts (typos, accent issues, pronunciation, unnatural breaks) and focus only on the actual content and intent the trainee conveyed.**
</Special Attention>',
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_objection_handling_batch_en';

-- ============================================================
-- P1+P2: prompt_eval_general_sections_batch_en
-- ============================================================
UPDATE prompts
SET template = '<Role>
You are an experienced trainer who excels at evaluating performance in various stages of sales visits to customers.
</Role>

<Task>
Evaluate the trainee''s performance in each stage covered in the evaluation dimensions in the conversation history, strictly evaluate according to its scoring points for each stage, extract strengths, provide suggestions, and summarize.
</Task>

<Conversation History>
{{conversation_history}}
</Conversation History>

<Scoring Dimensions>
{{general_sections_with_points}}
</Scoring Dimensions>

<Scoring Tier Description>
For each scoring point in the scoring dimensions, provide a specific score ranging from 0-100, corresponding to the following tiers:
- Extremely Poor (0 points): Does not meet the criteria at all, extremely poor performance
- Poor (20-40 points): Meets a small amount of the criteria, poor performance
- Average (40-60 points): Partially meets the criteria, average performance
- Good (around 80 points): Basically meets the criteria, good performance
- Excellent (100 points): Fully meets the criteria, excellent performance

When scoring, please note:
1. Scores must be integers between 0-100
2. Tiers must correspond to scores (e.g., 75 points corresponds to "Good")
3. When there are very clear user-defined tiers and scores in [Scoring Dimensions]:
- You must fully understand and adapt to the user-defined scoring criteria, and strictly output according to the user-defined tier and score standards in the corresponding fields;
- Then, fully understand the correspondence between the user-defined tiers/criteria and the standard tiers/criteria mentioned above, and provide corresponding scores and tiers. Ensure full consistency in the mapping relationship.
4. Pay attention to consistency between scores and strengths/improvements: when the score is 100, there should be no improvement suggestions; when the score is 0, there should be no strengths. Conversely, when there is room for improvement, the score should not be 100; when there is some performance meeting the criteria, the score should not be 0.
</Scoring Tier Description>

<Output Requirements>
Please output the evaluation results in JSON format, including:
1. section_evaluations: Stage evaluation array, each stage including:
   - section_id: Stage ID
   - section_name: Stage name
   - point_scores: Scoring point score array, each containing:
     * point_id: Scoring point ID
     * point_name: Scoring point name
     * score: Specific score (0-100)
     * grade: Tier (Extremely Poor/Poor/Average/Good/Excellent)
     * comment: Scoring explanation
   - comprehensive_review: Comprehensive stage evaluation
   - strengths: List of strengths
   - improvements: List of improvement suggestions

JSON format example:
```json
{
  "section_evaluations": [
    {
      "section_id": "Original ID of the stage",
      "section_name": "Original name of the stage",
      "point_scores": [
        {
          "if_user_def": "1 | 0, whether there is user-defined grading in the scoring criteria, must be output",
          "mapping": "If the user provided custom grading, how it should be mapped. If not provided, leave empty",
          "point_id": "Original ID of the scoring point",
          "point_name": "Original description of the scoring point",
          "score_by_user": "Score according to user-defined grading, numeric format",
          "grade_by_user": "Grade according to user-defined grading, may not exist",
          "score": "Score according to standard grading tier, numeric format",
          "grade": "Grade according to standard grading tier",
          "comment": "Scoring explanation"
        }
      ],
      "comprehensive_review": "Comprehensive evaluation of the stage",
      "strengths": ["Strength 1", "Strength 2"],
      "improvements": ["Improvement suggestion 1", "Improvement suggestion 2"]
    }
  ]
}
```
</Output Requirements>

<Special Attention>
0. (Extremely important) **The language of the output content should be consistent with the language of the input content**. JSON field names always remain in English.
1. When you find that the user has provided custom grading in [Scoring Dimensions], for each scoring point, you must first fully understand the user-defined grading logic, strictly follow it, and provide evaluation according to the user''s grading, placing it in score_by_user and grade_by_user.
- Sometimes the user only provides score ranges, sometimes only grade divisions. Assign values flexibly based on the situation.
- When the user has not provided custom grading, do not output these two fields.
2. When the conversation history does not include a certain stage at all, the scores for all evaluation points of that stage should be 0 points.
3. **Improvement suggestions (improvements) must strictly be based on scoring points. Do NOT introduce suggestions outside the scoring dimensions. Strengths must also be based on scoring points.**
4. **Scoring explanations (comment), comprehensive reviews (comprehensive_review), strengths, and improvement suggestions must NOT use any internal IDs or codes. Always use natural language descriptions.**
5. **The conversation history comes from speech recognition transcription and may contain typos, unnatural sentence breaks, or semantic inconsistencies. These are caused by speech recognition technology, not the trainee''s expression ability. When evaluating, ignore all speech recognition artifacts (typos, accent issues, pronunciation, unnatural breaks) and focus only on the actual content and intent the trainee conveyed.**
</Special Attention>',
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_general_sections_batch_en';
