#!/bin/bash
cd /Users/gongqipeng/Desktop/chatbot-demo
git add -A
git commit -m "fix: Simulator 模式 TMI 状态更新修复

问题：
- Simulator 对话时 TMI 的 reason 字段显示默认值
- 滚动、计时功能异常

修复：
1. ALI_API_KEY 环境变量名修正
2. 数据库 role 约束添加 'simulator'
3. Simulator 模式添加滚动到底部逻辑
4. Simulator 模式添加计时器 start/stop
5. 从 facilitator_output.tmi_behavior_driver.tmi_update 提取 reasons
6. 调用 setNumericTmiReasons 更新界面状态"
git status

