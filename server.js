const http = require("node:http");
const https = require("node:https");
const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const port = Number(process.env.PORT || 5173);
const openaiApiKey = process.env.OPENAI_API_KEY || "";
const configPath = path.join(root, "config.json");

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

function send(res, status, body, contentType = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": contentType });
  res.end(body);
}

function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath, "utf8"));
  } catch (error) {
    return {};
  }
}

function doubaoConfig() {
  return loadConfig().doubao || {};
}

function doubaoApiKey() {
  const config = doubaoConfig();
  return process.env.DOUBAO_API_KEY || process.env.ARK_API_KEY || config.apiKey || "";
}

function doubaoBaseUrl() {
  const config = doubaoConfig();
  return (
    process.env.DOUBAO_BASE_URL ||
    config.baseUrl ||
    "https://ark.cn-beijing.volces.com/api/v3"
  );
}

function publicConfig() {
  const doubao = doubaoConfig();
  return {
    doubao: {
      baseUrl: doubaoBaseUrl(),
      defaultModel: doubao.defaultModel || "Doubao-Seed-2.0-Code",
      models: Array.isArray(doubao.models) ? doubao.models : [],
    },
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error("请求体过大"));
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function parseApiUrl(baseUrl, pathname) {
  const url = new URL(pathname, `${baseUrl.replace(/\/+$/, "")}/`);
  return {
    hostname: url.hostname,
    path: `${url.pathname}${url.search}`,
  };
}

function proxyJson({ apiKey, hostname, path: requestPath, payload }) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const req = https.request(
      {
        hostname,
        path: requestPath,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          Authorization: `Bearer ${apiKey}`,
        },
      },
      (res) => {
        let responseBody = "";
        res.on("data", (chunk) => {
          responseBody += chunk;
        });
        res.on("end", () => {
          resolve({
            status: res.statusCode || 500,
            body: responseBody,
          });
        });
      },
    );

    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

async function handleAnswer(req, res) {
  try {
    const payload = JSON.parse(await readBody(req));
    const provider = payload.provider || "openai";

    if (provider === "doubao") {
      const apiKey = doubaoApiKey();

      if (!apiKey) {
        send(
          res,
          500,
          JSON.stringify({
            error: {
              message:
                "后端没有配置 DOUBAO_API_KEY 或 ARK_API_KEY。可以设置环境变量，或在页面中临时填写豆包 API Key。",
            },
          }),
        );
        return;
      }

      const { hostname, path: requestPath } = parseApiUrl(
        doubaoBaseUrl(),
        "chat/completions",
      );
      const result = await proxyJson({
        apiKey,
        hostname,
        path: requestPath,
        payload: {
          model: payload.model,
          messages: payload.messages,
        },
      });
      send(res, result.status, result.body);
      return;
    }

    if (!openaiApiKey) {
      send(
        res,
        500,
        JSON.stringify({
          error: {
            message:
              "后端没有配置 OPENAI_API_KEY。可以设置环境变量，或在页面中临时填写 API Key。",
          },
        }),
      );
      return;
    }

    const result = await proxyJson({
      apiKey: openaiApiKey,
      hostname: "api.openai.com",
      path: "/v1/responses",
      payload,
    });
    send(res, result.status, result.body);
  } catch (error) {
    send(
      res,
      500,
      JSON.stringify({ error: { message: error.message || "后端请求失败" } }),
    );
  }
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://localhost:${port}`);
  const requestedPath = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.normalize(path.join(root, requestedPath));
  const relativePath = path.relative(root, filePath);

  if (
    relativePath.startsWith("..") ||
    path.isAbsolute(relativePath) ||
    relativePath === "config.json"
  ) {
    send(res, 403, "Forbidden", "text/plain; charset=utf-8");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      send(res, 404, "Not found", "text/plain; charset=utf-8");
      return;
    }

    send(
      res,
      200,
      content,
      types[path.extname(filePath)] || "application/octet-stream",
    );
  });
}

const server = http.createServer((req, res) => {
  if (req.method === "POST" && req.url === "/api/answer") {
    handleAnswer(req, res);
    return;
  }

  if (req.method === "GET" && req.url === "/api/config") {
    send(res, 200, JSON.stringify(publicConfig()));
    return;
  }

  if (req.method === "GET" || req.method === "HEAD") {
    serveStatic(req, res);
    return;
  }

  send(res, 405, "Method not allowed", "text/plain; charset=utf-8");
});

server.listen(port, () => {
  console.log(`Interview helper running at http://localhost:${port}`);
});
