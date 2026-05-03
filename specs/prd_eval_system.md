  
后台：

- **App** 列表（比如 Sales Roleplay Chatbot，比如 ManaSim），在代码层面注册  
  - 对每个 app，维护 **input**（静态）变量（一个 input 就是 app 启动所需要的一组配置信息，实际上是 case，此时就也要包括 language）  
- App 中的 **Prompts**，只读（要修改，是开发任务）  
- 维护 **变量**，在代码层面注册，但支持贴标签  
- 维护 **simulators**（选择变量，必须遵循输出格式）  
  - 可以给 grader 贴标签，便于筛选  
- 维护 **graders**（选择变量，定义输出格式）  
  - 可以给 grader 贴标签，便于筛选  
- 其他配置  
  - 对话兜底轮数  
  - 不同 language 对应的对话模型  
  - 不同 language 对应的 grader 模型

对每个版本的 app，上述信息整体可保存为一个版本，各自没有版本。随时有一个草稿版，保存后才持久化为明确版本。
- App 的 input 结构变了时，或增删改了变量时，能带过来的是 simulators、graders（变量被修改/删减了的不能搞）

前台：
- Eval 管理：分为 conversational agent 和 general agent（先不做）  
  - 表格，每个 eval 有 task 数量、最后执行时间、当前状态（是否执行中）  
  - 新建 eval  
    - 选择 conversational agent \+ report workflow  
    - 确定 task：确定场景（input & simulator），选择 grader，确定 trial 次数，确定 language（完全应当区分）  
    - 支持批量设计 task  
    - 批量选择 grader  
  - 编辑/删除 eval  
- 执行 eval（状态切换到“执行中”）  
- 执行历史（eval 过程、结果）  
  - 总体情况：  
    - 总平均分、平均 trial 得分、平均 task 得分  
    - input × simulator 分数  
    - 各 grader 分数排行（可按标签排名）  
  - 详细情况  
    - 表格  
    - 一行是一个 task，表格中是当前进展（num of turns、是否结束对话）