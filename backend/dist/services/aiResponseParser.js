"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.aiResponseParser = exports.AIResponseParser = void 0;
class AIResponseParser {
    parseResponse(aiResponse) {
        const result = {
            psychologicalStateUpdate: null,
            response: null,
            isValid: false,
            rawContent: aiResponse,
            progressStatus: null,
            keyPointsUpdate: null
        };
        try {
            result.psychologicalStateUpdate = this.extractPsychologicalStateUpdate(aiResponse);
            if (!result.psychologicalStateUpdate) {
                result.progressStatus = this.extractProgressStatus(aiResponse);
                result.keyPointsUpdate = this.extractKeyPointsUpdate(aiResponse);
            }
            result.response = this.extractResponse(aiResponse);
            if (!result.response && aiResponse.trim().length > 0) {
                const hasXMLTags = /<(state_update|psychological_state_update|progress_status|key_points_update|response)>/i.test(aiResponse);
                if (!hasXMLTags) {
                    console.warn('AI回复未使用XML格式，使用整个回复作为response内容');
                    result.response = aiResponse.trim();
                }
                else {
                    console.warn('AI回复包含XML标签但缺少<response>，使用整个回复作为response内容');
                    result.response = aiResponse.trim();
                }
            }
            result.isValid = (result.response !== null && result.response.trim().length > 0) ||
                (result.psychologicalStateUpdate !== null) ||
                (result.keyPointsUpdate !== null);
        }
        catch (error) {
            console.error('AI回复解析失败:', error);
            result.isValid = false;
        }
        return result;
    }
    extractPsychologicalStateUpdate(content) {
        let match = content.match(/<state_update>\s*([\s\S]*?)\s*<\/state_update>/i);
        let tagType = 'state_update';
        if (!match) {
            match = content.match(/<psychological_state_update>\s*([\s\S]*?)\s*<\/psychological_state_update>/i);
            tagType = 'psychological_state_update';
        }
        if (!match) {
            let startMatch = content.match(/<state_update>\s*([\s\S]*)/i);
            tagType = 'state_update';
            if (!startMatch) {
                startMatch = content.match(/<psychological_state_update>\s*([\s\S]*)/i);
                tagType = 'psychological_state_update';
            }
            if (startMatch && startMatch[1]) {
                console.warn(`检测到缺少</${tagType}>结束标签，尝试宽松解析`);
                const nextTagMatch = startMatch[1].match(/([\s\S]*?)(?=<\w+>|$)/);
                if (nextTagMatch && nextTagMatch[1]) {
                    match = [startMatch[0], nextTagMatch[1]];
                }
            }
        }
        if (!match || !match[1]) {
            console.warn('未找到state_update或psychological_state_update标签内容');
            return null;
        }
        console.log(`使用${tagType}标签解析心理状态更新`);
        try {
            const jsonContent = this.extractAndRepairJson(match[1]);
            if (!jsonContent) {
                console.warn('无法提取有效的JSON内容');
                return null;
            }
            const parsed = JSON.parse(jsonContent);
            if (parsed.currentStage || parsed.customerState || parsed.trust || parsed.concernPoints || parsed.keyObjections || parsed.commitment) {
                console.log('成功解析心理状态更新，包含字段:', Object.keys(parsed));
                return parsed;
            }
        }
        catch (error) {
            console.warn('解析psychological_state_update失败，尝试部分解析:', error);
            const partialResult = this.attemptPartialParsing(match[1]);
            if (partialResult) {
                console.log('部分解析成功');
                return partialResult;
            }
        }
        return null;
    }
    extractProgressStatus(content) {
        const match = content.match(/<progress_status>\s*([\s\S]*?)\s*<\/progress_status>/i);
        if (!match || !match[1])
            return null;
        try {
            const jsonContent = this.extractJsonFromContent(match[1]);
            if (!jsonContent)
                return null;
            const parsed = JSON.parse(jsonContent);
            if (parsed['当前状态编号'] && parsed['当前状态名称']) {
                return {
                    当前状态编号: parsed['当前状态编号'],
                    当前状态名称: parsed['当前状态名称']
                };
            }
        }
        catch (error) {
            console.warn('解析progress_status失败:', error);
        }
        return null;
    }
    extractKeyPointsUpdate(content) {
        const match = content.match(/<key_points_update>\s*([\s\S]*?)\s*<\/key_points_update>/i);
        if (!match || !match[1])
            return null;
        try {
            const jsonContent = this.extractJsonFromContent(match[1]);
            if (!jsonContent)
                return null;
            const parsed = JSON.parse(jsonContent);
            if (parsed['关注点编号'] && parsed['关注点描述']) {
                return {
                    关注点编号: parsed['关注点编号'],
                    关注点描述: parsed['关注点描述'],
                    回应程度: parsed['回应程度'] || '',
                    回应情况总结: parsed['回应情况总结'] || ''
                };
            }
        }
        catch (error) {
            console.warn('解析key_points_update失败:', error);
        }
        return null;
    }
    extractResponse(content) {
        const completeMatch = content.match(/<response>\s*([\s\S]*?)\s*<\/response>/i);
        if (completeMatch && completeMatch[1]) {
            return completeMatch[1].trim();
        }
        const openTagMatch = content.match(/<response>\s*([\s\S]*?)$/i);
        if (openTagMatch && openTagMatch[1]) {
            const responseContent = openTagMatch[1].trim();
            if (responseContent.length > 0) {
                console.warn('检测到未关闭的<response>标签，使用容错模式提取内容');
                return responseContent;
            }
        }
        return null;
    }
    extractJsonFromContent(content) {
        const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/i);
        if (jsonMatch && jsonMatch[1]) {
            return jsonMatch[1].trim();
        }
        const trimmed = content.trim();
        if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
            return trimmed;
        }
        return null;
    }
    extractAndRepairJson(content) {
        const standardJson = this.extractJsonFromContent(content);
        if (standardJson) {
            try {
                JSON.parse(standardJson);
                return standardJson;
            }
            catch (error) {
                console.warn('标准JSON解析失败，尝试修复:', error);
            }
        }
        const repairedJson = this.repairCommonJsonIssues(content);
        if (repairedJson) {
            try {
                JSON.parse(repairedJson);
                console.log('JSON修复成功');
                return repairedJson;
            }
            catch (error) {
                console.warn('JSON修复后仍然解析失败:', error);
            }
        }
        return null;
    }
    repairCommonJsonIssues(content) {
        try {
            let jsonStr = content.trim();
            jsonStr = jsonStr.replace(/```json\s*/i, '').replace(/```\s*$/, '');
            const startIndex = jsonStr.indexOf('{');
            if (startIndex === -1)
                return null;
            let braceCount = 0;
            let endIndex = -1;
            for (let i = startIndex; i < jsonStr.length; i++) {
                if (jsonStr[i] === '{') {
                    braceCount++;
                }
                else if (jsonStr[i] === '}') {
                    braceCount--;
                    if (braceCount === 0) {
                        endIndex = i;
                        break;
                    }
                }
            }
            if (endIndex === -1) {
                console.warn('JSON缺少结束括号，尝试修复');
                jsonStr = jsonStr.substring(startIndex);
                const openBraces = (jsonStr.match(/\{/g) || []).length;
                const closeBraces = (jsonStr.match(/\}/g) || []).length;
                const missingBraces = openBraces - closeBraces;
                if (missingBraces > 0) {
                    jsonStr += '}'.repeat(missingBraces);
                }
            }
            else {
                jsonStr = jsonStr.substring(startIndex, endIndex + 1);
            }
            jsonStr = jsonStr
                .replace(/,(\s*[}\]])/g, '$1')
                .replace(/([{,]\s*)(\w+):/g, '$1"$2":')
                .replace(/:\s*([^",\[\]{}\s][^",\[\]{}]*?)(\s*[,}\]])/g, (match, value, suffix) => {
                if (!/^(true|false|null|\d+(\.\d+)?)$/.test(value.trim())) {
                    return `:"${value.trim()}"${suffix}`;
                }
                return match;
            });
            return jsonStr;
        }
        catch (error) {
            console.warn('JSON修复过程出错:', error);
            return null;
        }
    }
    attemptPartialParsing(content) {
        try {
            const result = {};
            const stageMatch = content.match(/"currentStage"\s*:\s*"([^"]+)"/i);
            if (stageMatch) {
                result.currentStage = stageMatch[1];
                console.log('部分解析：提取到currentStage =', stageMatch[1]);
            }
            const trustScoreMatch = content.match(/"score"\s*:\s*(\d+)/i);
            if (trustScoreMatch && trustScoreMatch[1]) {
                result.customerState = result.customerState || {};
                result.customerState.trust = { score: parseInt(trustScoreMatch[1]), progressSummary: '' };
                console.log('部分解析：提取到trust.score =', trustScoreMatch[1]);
            }
            const commitmentMatch = content.match(/"willingnessStatus"\s*:\s*"([^"]+)"/i);
            if (commitmentMatch) {
                result.customerState = result.customerState || {};
                result.customerState.commitment = { willingnessStatus: commitmentMatch[1], briefing: '' };
                console.log('部分解析：提取到willingnessStatus =', commitmentMatch[1]);
            }
            if (Object.keys(result).length > 0) {
                console.log('部分解析成功，提取到字段:', Object.keys(result));
                return result;
            }
        }
        catch (error) {
            console.warn('部分解析失败:', error);
        }
        return null;
    }
}
exports.AIResponseParser = AIResponseParser;
exports.aiResponseParser = new AIResponseParser();
//# sourceMappingURL=aiResponseParser.js.map