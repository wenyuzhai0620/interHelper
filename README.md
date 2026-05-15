# 面试练习助手

一个本地静态网页，用浏览器语音识别收集转写，推断“面试官/候选人”角色，并调用 OpenAI 或豆包生成练习用参考回答。

## 功能

- 浏览器 Web Speech API 实时转写语音。
- 支持手动打字输入面试官问题或候选人回答。
- 根据问句、关键词和长度启发式判断说话角色。
- 可点击每条转写的角色标签手动修正。
- 调用 OpenAI 或豆包生成参考回答、追问准备和澄清问题。
- 可生成 Python 代码解法，并以编辑器样式展示“代码、逻辑、复杂度”。
- 适合模拟面试、复盘、双方知情的辅助场景。

## 运行

豆包 key、默认模型和模型列表可以直接改 `config.json`：

```json
{
  "doubao": {
    "apiKey": "你的豆包 key",
    "baseUrl": "https://ark.cn-beijing.volces.com/api/v3",
    "defaultModel": "Doubao-Seed-2.0-Code",
    "models": [
      {
        "label": "Seed 2.0 Code",
        "value": "Doubao-Seed-2.0-Code"
      }
    ]
  }
}
```

`config.json` 只由后端读取，浏览器不能直接访问其中的 API Key。

```bash
OPENAI_API_KEY="你的 key" node server.js
```

使用豆包/火山方舟时：

```bash
node server.js
```

也可以继续用环境变量覆盖配置文件：

```bash
DOUBAO_BASE_URL="https://ark.cn-beijing.volces.com/api/v3" DOUBAO_API_KEY="你的 key" node server.js
```

然后打开：

```text
http://localhost:5173
```

Chrome 或 Edge 对 Web Speech API 支持较好。语音识别通常需要 `localhost` 或 HTTPS。

也可以只跑静态文件：

```bash
python3 -m http.server 5173
```

这种方式需要在页面里临时填写 API Key。

## 注意

前端直连模型 API 会让 API Key 暴露在浏览器环境中，只适合本机练习原型。长期使用请优先用 `server.js`，把 API Key 放在服务端环境变量里。

豆包/火山方舟的“模型”字段通常填写模型 ID 或控制台里创建的 Endpoint ID。页面会从 `config.json` 读取模型预设，也可以选择“自定义”后手填。页面默认使用 `https://ark.cn-beijing.volces.com/api/v3` 作为 API Base URL。
