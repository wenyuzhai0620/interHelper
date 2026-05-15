const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition || null;

const els = {
  provider: document.querySelector("#provider"),
  apiKey: document.querySelector("#apiKey"),
  apiKeyLabel: document.querySelector("#apiKeyLabel"),
  apiBase: document.querySelector("#apiBase"),
  apiBaseWrap: document.querySelector("#apiBaseWrap"),
  model: document.querySelector("#model"),
  modelLabel: document.querySelector("#modelLabel"),
  doubaoModelPreset: document.querySelector("#doubaoModelPreset"),
  doubaoModelWrap: document.querySelector("#doubaoModelWrap"),
  language: document.querySelector("#language"),
  context: document.querySelector("#context"),
  answerStyle: document.querySelector("#answerStyle"),
  voiceModeBtn: document.querySelector("#voiceModeBtn"),
  textModeBtn: document.querySelector("#textModeBtn"),
  voiceInputPanel: document.querySelector("#voiceInputPanel"),
  textInputPanel: document.querySelector("#textInputPanel"),
  manualText: document.querySelector("#manualText"),
  addQuestionBtn: document.querySelector("#addQuestionBtn"),
  addCandidateBtn: document.querySelector("#addCandidateBtn"),
  startBtn: document.querySelector("#startBtn"),
  stopBtn: document.querySelector("#stopBtn"),
  clearBtn: document.querySelector("#clearBtn"),
  clearBtnText: document.querySelector("#clearBtnText"),
  answerBtn: document.querySelector("#answerBtn"),
  codeBtn: document.querySelector("#codeBtn"),
  copyTranscriptBtn: document.querySelector("#copyTranscriptBtn"),
  copyAnswerBtn: document.querySelector("#copyAnswerBtn"),
  recordingStatus: document.querySelector("#recordingStatus"),
  liveText: document.querySelector("#liveText"),
  transcript: document.querySelector("#transcript"),
  roleGuess: document.querySelector("#roleGuess"),
  answer: document.querySelector("#answer"),
  codeEditor: document.querySelector("#codeEditor"),
};

const state = {
  recognition: null,
  isRecording: false,
  turns: [],
  outputMode: "answer",
  answerText: "",
  codeText: "",
  appConfig: {
    doubao: {
      baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
      defaultModel: "Doubao-Seed-2.0-Code",
      models: [
        { label: "Seed 2.0 Code", value: "Doubao-Seed-2.0-Code" },
        { label: "1.5 Pro 32K", value: "doubao-1-5-pro-32k-250115" },
      ],
    },
  },
};

const questionSignals = [
  "请介绍",
  "为什么",
  "怎么",
  "如何",
  "什么",
  "哪些",
  "讲一下",
  "说一下",
  "聊聊",
  "解释",
  "区别",
  "设计",
  "遇到",
  "优缺点",
  "原理",
  "why",
  "how",
  "what",
  "when",
  "where",
  "tell me",
  "explain",
  "describe",
];

function nowTime() {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date());
}

function inferRole(text) {
  const clean = text.trim().toLowerCase();
  const questionMark = /[?？]$/.test(clean);
  const hasSignal = questionSignals.some((signal) => clean.includes(signal));
  const isLongAnswer = clean.length > 90 && !questionMark;

  if ((questionMark || hasSignal) && !isLongAnswer) {
    return "interviewer";
  }

  return "candidate";
}

function roleLabel(role) {
  return role === "interviewer" ? "面试官" : "候选人";
}

function extractLatestQuestion() {
  const interviewerTurns = state.turns.filter((turn) => turn.role === "interviewer");
  return interviewerTurns.at(-1)?.text || "";
}

function renderTranscript() {
  els.transcript.innerHTML = "";

  state.turns.forEach((turn, index) => {
    const item = document.createElement("article");
    item.className = "utterance";

    const roleButton = document.createElement("button");
    roleButton.type = "button";
    roleButton.className = `role ${turn.role === "candidate" ? "candidate" : ""}`;
    roleButton.textContent = roleLabel(turn.role);
    roleButton.title = "点击切换角色";
    roleButton.addEventListener("click", () => {
      state.turns[index].role =
        state.turns[index].role === "interviewer" ? "candidate" : "interviewer";
      updateQuestionStatus();
      renderTranscript();
    });

    const body = document.createElement("div");
    const text = document.createElement("div");
    text.className = "text";
    text.textContent = turn.text;
    const meta = document.createElement("div");
    meta.className = "meta";
    meta.textContent = turn.time;

    body.append(text, meta);
    item.append(roleButton, body);
    els.transcript.appendChild(item);
  });

  els.transcript.scrollTop = els.transcript.scrollHeight;
}

function updateQuestionStatus() {
  const latest = extractLatestQuestion();
  els.roleGuess.textContent = latest
    ? `最近识别到的面试官问题：${latest}`
    : "还没有识别到问题。可以点击每条转写左侧标签手动切换角色。";
}

function addTurn(text) {
  const normalized = text.trim();
  if (!normalized) return;

  state.turns.push({
    text: normalized,
    role: inferRole(normalized),
    time: nowTime(),
  });
  updateQuestionStatus();
  renderTranscript();
}

function addManualTurn(role) {
  const normalized = els.manualText.value.trim();
  if (!normalized) return;

  state.turns.push({
    text: normalized,
    role,
    time: nowTime(),
  });
  els.manualText.value = "";
  updateQuestionStatus();
  renderTranscript();
}

function clearConversation() {
  state.turns = [];
  els.liveText.textContent = "等待语音输入...";
  els.manualText.value = "";
  setAnswerOutput(
    "识别到面试官问题后，可以生成参考回答、澄清问题和追问方向。",
    true,
  );
  els.codeEditor.value = "";
  updateQuestionStatus();
  renderTranscript();
}

function setRecording(active) {
  state.isRecording = active;
  els.startBtn.disabled = active;
  els.stopBtn.disabled = !active;
  els.recordingStatus.textContent = active ? "识别中" : "已停止";
  els.recordingStatus.classList.toggle("recording", active);
}

function setupRecognition() {
  if (!SpeechRecognition) {
    els.liveText.textContent =
      "当前浏览器不支持 Web Speech API。请尝试 Chrome 或 Edge。";
    els.startBtn.disabled = true;
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = els.language.value;

  recognition.onresult = (event) => {
    let interim = "";

    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      const text = result[0].transcript;

      if (result.isFinal) {
        addTurn(text);
      } else {
        interim += text;
      }
    }

    els.liveText.textContent = interim || "正在听...";
  };

  recognition.onerror = (event) => {
    els.liveText.textContent = `语音识别出错：${event.error}`;
    setRecording(false);
  };

  recognition.onend = () => {
    if (state.isRecording) {
      recognition.start();
    }
  };

  state.recognition = recognition;
}

function setInputMode(mode) {
  const isVoice = mode === "voice";

  els.voiceInputPanel.hidden = !isVoice;
  els.textInputPanel.hidden = isVoice;
  els.voiceModeBtn.classList.toggle("active", isVoice);
  els.textModeBtn.classList.toggle("active", !isVoice);

  if (!isVoice && state.isRecording) {
    state.recognition?.stop();
    setRecording(false);
  }
}

function transcriptText() {
  return state.turns
    .map((turn) => `${roleLabel(turn.role)}：${turn.text}`)
    .join("\n");
}

function buildAnswerPrompt() {
  const latestQuestion = extractLatestQuestion();
  const style = {
    structured: "结构化输出，优先使用 STAR 或分点框架，适合候选人练习。",
    concise: "输出简洁自然，像口头回答，避免过长。",
    deep: "输出深入一些，补充可能的追问、技术细节和风险取舍。",
  }[els.answerStyle.value];

  return [
    {
      role: "system",
      content:
        "你是一个面试练习教练。只提供练习用参考回答、回答思路、澄清问题和改进建议，不代替候选人在未披露的真实面试中实时作答。回答必须有条理，优先用 Markdown 有序列表。",
    },
    {
      role: "user",
      content: `岗位/背景：${els.context.value || "未提供"}

最近面试官问题：${latestQuestion || "未识别到明确问题，请根据转写判断最可能的问题。"}

完整转写：
${transcriptText() || "暂无转写"}

要求：
请使用 Markdown，并严格按下面结构分行回答：
1. 问题判断
2. 参考回答
3. 延展要点
4. 可能追问
如果问题不清楚，把“澄清问题”放在第 1 点里。
回答风格：${style}`,
    },
  ];
}

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderInlineMarkdown(text) {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

function renderMarkdownBlocks(text) {
  const lines = text.split(/\r?\n/);
  const html = [];
  let paragraph = [];
  let ordered = [];
  let unordered = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    html.push(`<p>${paragraph.map(renderInlineMarkdown).join("<br>")}</p>`);
    paragraph = [];
  };

  const flushOrdered = () => {
    if (!ordered.length) return;
    html.push(`<ol>${ordered.map((item) => `<li>${renderInlineMarkdown(item)}</li>`).join("")}</ol>`);
    ordered = [];
  };

  const flushUnordered = () => {
    if (!unordered.length) return;
    html.push(`<ul>${unordered.map((item) => `<li>${renderInlineMarkdown(item)}</li>`).join("")}</ul>`);
    unordered = [];
  };

  const flushAll = () => {
    flushParagraph();
    flushOrdered();
    flushUnordered();
  };

  lines.forEach((line) => {
    const trimmed = line.trim();
    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
    const orderedItem = trimmed.match(/^\d+\.\s+(.+)$/);
    const unorderedItem = trimmed.match(/^[-*]\s+(.+)$/);

    if (!trimmed) {
      flushAll();
      return;
    }

    if (heading) {
      flushAll();
      const level = heading[1].length + 2;
      html.push(`<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`);
      return;
    }

    if (orderedItem) {
      flushParagraph();
      flushUnordered();
      ordered.push(orderedItem[1]);
      return;
    }

    if (unorderedItem) {
      flushParagraph();
      flushOrdered();
      unordered.push(unorderedItem[1]);
      return;
    }

    flushOrdered();
    flushUnordered();
    paragraph.push(line);
  });

  flushAll();
  return html.join("");
}

function renderMarkdown(text) {
  const parts = [];
  const fencePattern = /```(\w+)?\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = fencePattern.exec(text)) !== null) {
    parts.push(renderMarkdownBlocks(text.slice(lastIndex, match.index)));
    const language = match[1] ? ` data-language="${escapeHtml(match[1])}"` : "";
    parts.push(`<pre${language}><code>${escapeHtml(match[2].trim())}</code></pre>`);
    lastIndex = fencePattern.lastIndex;
  }

  parts.push(renderMarkdownBlocks(text.slice(lastIndex)));
  return parts.join("");
}

function buildCodePrompt() {
  const latestQuestion = extractLatestQuestion();

  return [
    {
      role: "system",
      content:
        "你是一个算法面试练习教练。只帮助用户练习和复盘题目。输出必须严格包含三段：代码、逻辑、复杂度；不要输出寒暄、免责声明、Markdown 标题之外的其他内容。",
    },
    {
      role: "user",
      content: `岗位/背景：${els.context.value || "未提供"}

最近面试官问题：${latestQuestion || "未识别到明确问题，请根据转写判断最可能的编程题。"}

完整转写：
${transcriptText() || "暂无转写"}

请用 Python 3 生成解法。只返回以下三块内容：
代码：
\`\`\`python
完整 Python 代码
\`\`\`
逻辑：
用简短中文说明核心思路。
复杂度：
时间复杂度和空间复杂度。`,
    },
  ];
}

function extractResponseText(data) {
  if (data.output_text) return data.output_text;
  if (data.choices?.[0]?.message?.content) return data.choices[0].message.content;

  return (data.output || [])
    .flatMap((item) => item.content || [])
    .map((content) => content.text || "")
    .filter(Boolean)
    .join("\n");
}

function normalizeBaseUrl(url) {
  return url.trim().replace(/\/+$/, "");
}

function providerErrorName() {
  return els.provider.value === "doubao" ? "豆包 API" : "OpenAI API";
}

function providerRequest(apiKey, messages) {
  const provider = els.provider.value;
  const model = els.model.value.trim();

  if (provider === "doubao") {
    const payload = {
      provider,
      model: model || "请输入豆包模型或 Endpoint ID",
      messages,
    };

    if (!apiKey) {
      return {
        endpoint: "/api/answer",
        headers: { "Content-Type": "application/json" },
        payload,
      };
    }

    return {
      endpoint: `${normalizeBaseUrl(els.apiBase.value)}/chat/completions`,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      payload: {
        model: payload.model,
        messages,
      },
    };
  }

  const payload = {
    provider,
    model: model || "gpt-5-mini",
    input: messages,
  };

  if (!apiKey) {
    return {
      endpoint: "/api/answer",
      headers: { "Content-Type": "application/json" },
      payload,
    };
  }

  return {
    endpoint: "https://api.openai.com/v1/responses",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    payload,
  };
}

async function generateAnswer() {
  const apiKey = els.apiKey.value.trim();
  setAnswerOutput("正在生成参考回答...");
  els.answerBtn.disabled = true;

  try {
    const request = providerRequest(apiKey, buildAnswerPrompt());

    const response = await fetch(request.endpoint, {
      method: "POST",
      headers: request.headers,
      body: JSON.stringify(request.payload),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error?.message || `${providerErrorName()} 请求失败`);
    }

    setAnswerOutput(extractResponseText(data) || "没有收到可显示的回答。");
  } catch (error) {
    setAnswerOutput(`生成失败：${error.message}`);
  } finally {
    els.answerBtn.disabled = false;
  }
}

async function generateCode() {
  const apiKey = els.apiKey.value.trim();
  setCodeOutput("正在生成 Python 代码...");
  els.codeBtn.disabled = true;

  try {
    const request = providerRequest(apiKey, buildCodePrompt());

    const response = await fetch(request.endpoint, {
      method: "POST",
      headers: request.headers,
      body: JSON.stringify(request.payload),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error?.message || `${providerErrorName()} 请求失败`);
    }

    setCodeOutput(extractResponseText(data) || "没有收到可显示的代码。");
  } catch (error) {
    setCodeOutput(`生成失败：${error.message}`);
  } finally {
    els.codeBtn.disabled = false;
  }
}

function setAnswerOutput(text, empty = false) {
  state.outputMode = "answer";
  state.answerText = text;
  els.answer.hidden = false;
  els.codeEditor.hidden = true;
  els.answer.className = `answer ${empty ? "empty" : ""}`.trim();
  if (empty) {
    els.answer.textContent = text;
  } else {
    els.answer.innerHTML = renderMarkdown(text);
  }
}

function setCodeOutput(text) {
  state.outputMode = "code";
  state.codeText = text;
  els.answer.hidden = true;
  els.codeEditor.hidden = false;
  els.codeEditor.value = text;
}

function updateProviderUi() {
  const provider = els.provider.value;
  const isDoubao = provider === "doubao";

  els.apiBaseWrap.hidden = !isDoubao;
  els.doubaoModelWrap.hidden = !isDoubao;
  els.apiKeyLabel.textContent = isDoubao ? "豆包 API Key" : "OpenAI API Key";
  els.apiKey.placeholder = isDoubao ? "火山方舟 API Key" : "sk-...";
  els.modelLabel.textContent = isDoubao ? "模型 / Endpoint ID" : "模型";

  if (isDoubao && els.model.value === "gpt-5-mini") {
    const defaultModel =
      state.appConfig.doubao?.defaultModel ||
      state.appConfig.doubao?.models?.[0]?.value ||
      "Doubao-Seed-2.0-Code";
    els.doubaoModelPreset.value = defaultModel;
    els.model.value = els.doubaoModelPreset.value;
  }

  if (!isDoubao && els.model.value.toLowerCase().startsWith("doubao-")) {
    els.model.value = "gpt-5-mini";
  }
}

function applyDoubaoPreset() {
  if (els.doubaoModelPreset.value !== "custom") {
    els.model.value = els.doubaoModelPreset.value;
  }
}

function applyConfigToDoubaoControls() {
  const config = state.appConfig.doubao || {};
  const models = Array.isArray(config.models) ? config.models : [];

  els.apiBase.value =
    config.baseUrl || "https://ark.cn-beijing.volces.com/api/v3";
  els.doubaoModelPreset.innerHTML = "";

  models.forEach((model) => {
    const option = document.createElement("option");
    option.value = model.value;
    option.textContent = model.label || model.value;
    els.doubaoModelPreset.appendChild(option);
  });

  const defaultModel = config.defaultModel || models[0]?.value;
  if (defaultModel && !models.some((model) => model.value === defaultModel)) {
    const option = document.createElement("option");
    option.value = defaultModel;
    option.textContent = defaultModel;
    els.doubaoModelPreset.appendChild(option);
  }

  const customOption = document.createElement("option");
  customOption.value = "custom";
  customOption.textContent = "自定义";
  els.doubaoModelPreset.appendChild(customOption);

  if (defaultModel) {
    els.doubaoModelPreset.value = defaultModel;
    if (els.provider.value === "doubao") {
      els.model.value = defaultModel;
    }
  }
}

async function loadAppConfig() {
  try {
    const response = await fetch("/api/config");
    if (!response.ok) return;

    const config = await response.json();
    state.appConfig = {
      ...state.appConfig,
      ...config,
      doubao: {
        ...state.appConfig.doubao,
        ...(config.doubao || {}),
      },
    };
    applyConfigToDoubaoControls();
  } catch (error) {
    applyConfigToDoubaoControls();
  }
}

async function copyText(text) {
  if (!text.trim()) return;
  await navigator.clipboard.writeText(text);
}

els.startBtn.addEventListener("click", () => {
  if (!state.recognition) setupRecognition();
  if (!state.recognition) return;

  state.recognition.lang = els.language.value;
  state.recognition.start();
  els.liveText.textContent = "正在听...";
  setRecording(true);
});

els.stopBtn.addEventListener("click", () => {
  state.recognition?.stop();
  setRecording(false);
});

els.manualText.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    addManualTurn("interviewer");
  }
});

els.voiceModeBtn.addEventListener("click", () => setInputMode("voice"));
els.textModeBtn.addEventListener("click", () => setInputMode("text"));
els.addQuestionBtn.addEventListener("click", () => addManualTurn("interviewer"));
els.addCandidateBtn.addEventListener("click", () => addManualTurn("candidate"));
els.clearBtn.addEventListener("click", clearConversation);
els.clearBtnText.addEventListener("click", clearConversation);
els.answerBtn.addEventListener("click", generateAnswer);
els.codeBtn.addEventListener("click", generateCode);
els.copyTranscriptBtn.addEventListener("click", () => copyText(transcriptText()));
els.copyAnswerBtn.addEventListener("click", () => {
  const text = state.outputMode === "code" ? state.codeText : state.answerText;
  copyText(text || els.answer.textContent);
});
els.provider.addEventListener("change", updateProviderUi);
els.doubaoModelPreset.addEventListener("change", applyDoubaoPreset);
els.language.addEventListener("change", () => {
  if (state.recognition) state.recognition.lang = els.language.value;
});

setupRecognition();
setInputMode("voice");
loadAppConfig();
updateProviderUi();
updateQuestionStatus();
