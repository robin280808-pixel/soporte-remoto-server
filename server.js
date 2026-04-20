const express = require("express");
const { WebSocketServer } = require("ws");
const http = require("http");

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const sessions = {};

function generateCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

wss.on("connection", (ws) => {
  ws.on("message", (data) => {
    let msg;
    try { msg = JSON.parse(data); } catch { return; }
    const { type, code, payload } = msg;

    if (type === "create_session") {
      const sessionCode = generateCode();
      sessions[sessionCode] = { agent: ws, client: null };
      ws.sessionCode = sessionCode;
      ws.role = "agent";
      ws.send(JSON.stringify({ type: "session_created", code: sessionCode }));
    } else if (type === "join_session") {
      const session = sessions[code];
      if (!session) { ws.send(JSON.stringify({ type: "error", message: "Código inválido" })); return; }
      session.client = ws;
      ws.sessionCode = code;
      ws.role = "client";
      if (session.agent?.readyState === 1) session.agent.send(JSON.stringify({ type: "client_joined" }));
      ws.send(JSON.stringify({ type: "joined", code }));
    } else if (["offer","answer","ice_candidate","screen_share_started","screen_share_stopped"].includes(type)) {
      const session = sessions[ws.sessionCode];
      if (!session) return;
      const target = ws.role === "agent" ? session.client : session.agent;
      if (target?.readyState === 1) target.send(JSON.stringify({ type, payload }));
    }
  });

  ws.on("close", () => {
    if (ws.sessionCode && sessions[ws.sessionCode]) {
      const session = sessions[ws.sessionCode];
      const other = ws.role === "agent" ? session.client : session.agent;
      if (other?.readyState === 1) other.send(JSON.stringify({ type: "peer_disconnected" }));
      if (ws.role === "agent") delete sessions[ws.sessionCode];
    }
  });
});

app.get("/", (_, res) => res.json({ status: "ok" }));
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Servidor corriendo en puerto ${PORT}`));
