import { 
  ParsedAIResponse, 
  PsychologicalStateUpdate,
  // 保留旧类型用于向后兼容
  ProgressStatus, 
  KeyPointsUpdate 
} from '../types';

/**
 * AI回复解析器 - Linus风格：简单、直接、可靠
 * 
 * 解析AI回复中的新格式：
 * <psychological_state_update>...</psychological_state_update>
 * <response>...</response>
 * 
 * 同时支持旧格式（向后兼容）：
 * <progress_status>...</progress_status>
 * <key_points_update>...</key_points_update>
 * <response>...</response>
 */
export class AIResponseParser {
  
  /**
   * 解析AI回复
   * @param aiResponse AI的原始回复
   * @returns 解析结果
   */
  parseResponse(aiResponse: string): ParsedAIResponse {
    const result: ParsedAIResponse = {
      psychologicalStateUpdate: null,
      response: null,
      isValid: false,
      rawContent: aiResponse,
      // 保留旧字段用于向后兼容
      progressStatus: null,
      keyPointsUpdate: null
    };

    try {
      // 优先尝试解析新格式
      result.psychologicalStateUpdate = this.extractPsychologicalStateUpdate(aiResponse);
      
      // 如果没有新格式，尝试解析旧格式（向后兼容）
      if (!result.psychologicalStateUpdate) {
        result.progressStatus = this.extractProgressStatus(aiResponse);
        result.keyPointsUpdate = this.extractKeyPointsUpdate(aiResponse);
      }
      
      // 解析response（新旧格式都需要）
      result.response = this.extractResponse(aiResponse);
      
      // 增强的容错逻辑
      if (!result.response && aiResponse.trim().length > 0) {
        // 检查是否有任何XML标签
        const hasXMLTags = /<(state_update|psychological_state_update|progress_status|key_points_update|response)>/i.test(aiResponse);
        
        if (!hasXMLTags) {
          // 完全没有XML标签，使用整个回复作为response
          console.warn('AI回复未使用XML格式，使用整个回复作为response内容');
          result.response = aiResponse.trim();
        } else {
          // 有XML标签但没有response标签，这是不完整的输出
          console.warn('AI回复包含XML标签但缺少<response>，使用整个回复作为response内容');
          result.response = aiResponse.trim();
        }
      }
      
      // 验证条件：有response内容，或者有新的心理状态更新，或者有旧的更新
      result.isValid = (result.response !== null && result.response.trim().length > 0) || 
                       (result.psychologicalStateUpdate !== null) ||
                       (result.keyPointsUpdate !== null);
      
    } catch (error) {
      console.error('AI回复解析失败:', error);
      result.isValid = false;
    }

    return result;
  }

  /**
   * 提取心理状态更新（支持新旧标签格式）
   */
  private extractPsychologicalStateUpdate(content: string): PsychologicalStateUpdate | null {
    // 第一层：尝试新格式标签 <state_update>
    let match = content.match(/<state_update>\s*([\s\S]*?)\s*<\/state_update>/i);
    let tagType = 'state_update';
    
    // 第二层：尝试旧格式标签 <psychological_state_update>（向后兼容）
    if (!match) {
      match = content.match(/<psychological_state_update>\s*([\s\S]*?)\s*<\/psychological_state_update>/i);
      tagType = 'psychological_state_update';
    }
    
    // 第三层：宽松解析（缺少结束标签）
    if (!match) {
      // 尝试新格式的开始标签
      let startMatch = content.match(/<state_update>\s*([\s\S]*)/i);
      tagType = 'state_update';
      
      // 如果没有新格式，尝试旧格式
      if (!startMatch) {
        startMatch = content.match(/<psychological_state_update>\s*([\s\S]*)/i);
        tagType = 'psychological_state_update';
      }
      
      if (startMatch && startMatch[1]) {
        console.warn(`检测到缺少</${tagType}>结束标签，尝试宽松解析`);
        // 尝试找到下一个XML标签作为结束点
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
      // 第三层：增强的JSON提取和修复
      const jsonContent = this.extractAndRepairJson(match[1]);
      if (!jsonContent) {
        console.warn('无法提取有效的JSON内容');
        return null;
      }

      const parsed = JSON.parse(jsonContent);
      
      // 验证新格式的字段
      if (parsed.currentStage || parsed.customerState || parsed.trust || parsed.concernPoints || parsed.keyObjections || parsed.commitment) {
        console.log('成功解析心理状态更新，包含字段:', Object.keys(parsed));
        return parsed as PsychologicalStateUpdate;
      }
    } catch (error) {
      console.warn('解析psychological_state_update失败，尝试部分解析:', error);
      
      // 第四层：部分解析尝试
      const partialResult = this.attemptPartialParsing(match[1]);
      if (partialResult) {
        console.log('部分解析成功');
        return partialResult;
      }
    }

    return null;
  }

  /**
   * 提取进度状态（向后兼容）
   */
  private extractProgressStatus(content: string): ProgressStatus | null {
    const match = content.match(/<progress_status>\s*([\s\S]*?)\s*<\/progress_status>/i);
    if (!match || !match[1]) return null;

    try {
      const jsonContent = this.extractJsonFromContent(match[1]);
      if (!jsonContent) return null;

      const parsed = JSON.parse(jsonContent);
      
      // 验证必要字段
      if (parsed['当前状态编号'] && parsed['当前状态名称']) {
        return {
          当前状态编号: parsed['当前状态编号'],
          当前状态名称: parsed['当前状态名称']
        };
      }
    } catch (error) {
      console.warn('解析progress_status失败:', error);
    }

    return null;
  }

  /**
   * 提取关注点更新
   */
  private extractKeyPointsUpdate(content: string): KeyPointsUpdate | null {
    const match = content.match(/<key_points_update>\s*([\s\S]*?)\s*<\/key_points_update>/i);
    if (!match || !match[1]) return null;

    try {
      const jsonContent = this.extractJsonFromContent(match[1]);
      if (!jsonContent) return null;

      const parsed = JSON.parse(jsonContent);
      
      // 验证必要字段
      if (parsed['关注点编号'] && parsed['关注点描述']) {
        return {
          关注点编号: parsed['关注点编号'],
          关注点描述: parsed['关注点描述'],
          回应程度: parsed['回应程度'] || '',
          回应情况总结: parsed['回应情况总结'] || ''
        };
      }
    } catch (error) {
      console.warn('解析key_points_update失败:', error);
    }

    return null;
  }

  /**
   * 提取回复内容
   * 支持容错：如果没有</response>结束标签，则提取<response>之后的所有内容
   */
  private extractResponse(content: string): string | null {
    // 首先尝试匹配完整的<response>...</response>标签
    const completeMatch = content.match(/<response>\s*([\s\S]*?)\s*<\/response>/i);
    if (completeMatch && completeMatch[1]) {
      return completeMatch[1].trim();
    }

    // 如果没有完整匹配，尝试匹配只有开始标签的情况
    const openTagMatch = content.match(/<response>\s*([\s\S]*?)$/i);
    if (openTagMatch && openTagMatch[1]) {
      const responseContent = openTagMatch[1].trim();
      // 确保内容不为空
      if (responseContent.length > 0) {
        console.warn('检测到未关闭的<response>标签，使用容错模式提取内容');
        return responseContent;
      }
    }

    return null;
  }

  /**
   * 从内容中提取JSON - 处理```json```包裹的情况
   */
  private extractJsonFromContent(content: string): string | null {
    // 先尝试提取```json```包裹的内容
    const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/i);
    if (jsonMatch && jsonMatch[1]) {
      return jsonMatch[1].trim();
    }

    // 如果没有```json```包裹，尝试直接解析
    const trimmed = content.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      return trimmed;
    }

    return null;
  }

  /**
   * 增强的JSON提取和修复
   */
  private extractAndRepairJson(content: string): string | null {
    // 第一步：尝试标准JSON提取
    const standardJson = this.extractJsonFromContent(content);
    if (standardJson) {
      try {
        JSON.parse(standardJson);
        return standardJson;
      } catch (error) {
        console.warn('标准JSON解析失败，尝试修复:', error);
      }
    }
    
    // 第二步：尝试修复常见的JSON问题
    const repairedJson = this.repairCommonJsonIssues(content);
    if (repairedJson) {
      try {
        JSON.parse(repairedJson);
        console.log('JSON修复成功');
        return repairedJson;
      } catch (error) {
        console.warn('JSON修复后仍然解析失败:', error);
      }
    }
    
    return null;
  }

  /**
   * 修复常见的JSON问题
   */
  private repairCommonJsonIssues(content: string): string | null {
    try {
      // 提取可能的JSON内容
      let jsonStr = content.trim();
      
      // 移除```json```标记
      jsonStr = jsonStr.replace(/```json\s*/i, '').replace(/```\s*$/, '');
      
      // 查找JSON对象的开始和结束
      const startIndex = jsonStr.indexOf('{');
      if (startIndex === -1) return null;
      
      // 尝试找到匹配的结束括号
      let braceCount = 0;
      let endIndex = -1;
      
      for (let i = startIndex; i < jsonStr.length; i++) {
        if (jsonStr[i] === '{') {
          braceCount++;
        } else if (jsonStr[i] === '}') {
          braceCount--;
          if (braceCount === 0) {
            endIndex = i;
            break;
          }
        }
      }
      
      // 如果没找到匹配的结束括号，尝试添加
      if (endIndex === -1) {
        console.warn('JSON缺少结束括号，尝试修复');
        jsonStr = jsonStr.substring(startIndex);
        // 计算需要添加的结束括号数量
        const openBraces = (jsonStr.match(/\{/g) || []).length;
        const closeBraces = (jsonStr.match(/\}/g) || []).length;
        const missingBraces = openBraces - closeBraces;
        
        if (missingBraces > 0) {
          jsonStr += '}'.repeat(missingBraces);
        }
      } else {
        jsonStr = jsonStr.substring(startIndex, endIndex + 1);
      }
      
      // 修复常见的JSON格式问题
      jsonStr = jsonStr
        .replace(/,(\s*[}\]])/g, '$1') // 移除多余的逗号
        .replace(/([{,]\s*)(\w+):/g, '$1"$2":') // 为属性名添加引号（如果缺少）
        .replace(/:\s*([^",\[\]{}\s][^",\[\]{}]*?)(\s*[,}\]])/g, (match, value, suffix) => {
          // 为未加引号的字符串值添加引号（但跳过数字、布尔值等）
          if (!/^(true|false|null|\d+(\.\d+)?)$/.test(value.trim())) {
            return `:"${value.trim()}"${suffix}`;
          }
          return match;
        });
      
      return jsonStr;
    } catch (error) {
      console.warn('JSON修复过程出错:', error);
      return null;
    }
  }

  /**
   * 部分解析尝试
   */
  private attemptPartialParsing(content: string): PsychologicalStateUpdate | null {
    try {
      const result: any = {};
      
      // 尝试提取currentStage
      const stageMatch = content.match(/"currentStage"\s*:\s*"([^"]+)"/i);
      if (stageMatch) {
        result.currentStage = stageMatch[1];
        console.log('部分解析：提取到currentStage =', stageMatch[1]);
      }
      
      // 尝试提取trust信息
      const trustScoreMatch = content.match(/"score"\s*:\s*(\d+)/i);
      if (trustScoreMatch && trustScoreMatch[1]) {
        result.customerState = result.customerState || {};
        result.customerState.trust = { score: parseInt(trustScoreMatch[1]), progressSummary: '' };
        console.log('部分解析：提取到trust.score =', trustScoreMatch[1]);
      }
      
      // 尝试提取commitment信息
      const commitmentMatch = content.match(/"willingnessStatus"\s*:\s*"([^"]+)"/i);
      if (commitmentMatch) {
        result.customerState = result.customerState || {};
        result.customerState.commitment = { willingnessStatus: commitmentMatch[1], briefing: '' };
        console.log('部分解析：提取到willingnessStatus =', commitmentMatch[1]);
      }
      
      // 如果提取到任何有用信息，返回结果
      if (Object.keys(result).length > 0) {
        console.log('部分解析成功，提取到字段:', Object.keys(result));
        return result;
      }
    } catch (error) {
      console.warn('部分解析失败:', error);
    }
    
    return null;
  }
}

// 单例导出 - Linus风格：简单直接
export const aiResponseParser = new AIResponseParser();
