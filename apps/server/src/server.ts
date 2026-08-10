import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import {
  ARMY_BY_ID,
  CONTENT_VERSION,
  applyCommand,
  createBattle,
  isBattleCommand,
  type BattleChatMessage,
  type BattleState,
  type ClientMessage,
  type ServerMessage,
  type Side,
} from "@ironbound/game";
import { WebSocket, WebSocketServer } from "ws";

const PORT = Number.parseInt(process.env.PORT ?? "8787", 10);
const HOST = process.env.HOST ?? "0.0.0.0";
const allowedOrigins = new Set((process.env.ALLOWED_ORIGINS ?? "").split(",").map((value) => value.trim()).filter(Boolean));

interface LiveSocket extends WebSocket {
  isAlive: boolean;
  sessionToken?: string;
  commandTimes: number[];
}

interface Session {
  id: string;
  token: string;
  socket?: LiveSocket;
  name: string;
  armyId?: string;
  waiting: boolean;
  matchId?: string;
  side?: Side;
  lastSeenAt: number;
}

interface Match {
  id: string;
  state: BattleState;
  players: Record<Side, string>;
  processed: Map<string, ServerMessage>;
  chat: BattleChatMessage[];
  processedChat: Map<string, BattleChatMessage>;
}

const sessions = new Map<string, Session>();
const matches = new Map<string, Match>();
const waiting: string[] = [];

function send(socket: WebSocket | undefined, message: ServerMessage): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function reject(session: Session | undefined, code: string, message: string, requestId?: string, state?: BattleState): void {
  send(session?.socket, { type: "battle.rejected", code, message, requestId, state });
}

function createSession(socket: LiveSocket): Session {
  const session: Session = {
    id: randomUUID(),
    token: randomBytes(24).toString("base64url"),
    socket,
    name: "Странник",
    waiting: false,
    lastSeenAt: Date.now(),
  };
  sessions.set(session.token, session);
  return session;
}

function attachSession(socket: LiveSocket, requestedToken?: string): Session {
  const resumed = requestedToken ? sessions.get(requestedToken) : undefined;
  const session = resumed ?? createSession(socket);
  if (resumed?.socket && resumed.socket !== socket) resumed.socket.close(4001, "Сессия открыта в другой вкладке");
  session.socket = socket;
  session.lastSeenAt = Date.now();
  socket.sessionToken = session.token;
  send(socket, { type: "welcome", sessionId: session.id, resumeToken: session.token, contentVersion: CONTENT_VERSION });

  if (session.matchId && session.side) {
    const match = matches.get(session.matchId);
    if (match) {
      send(socket, { type: "battle.started", matchId: match.id, side: session.side, state: match.state, chat: match.chat });
      const opponent = sessions.get(match.players[session.side === "blue" ? "red" : "blue"]);
      send(opponent?.socket, { type: "opponent.connection", connected: true });
    }
  } else if (session.waiting && session.armyId) {
    send(socket, { type: "queue.waiting", armyId: session.armyId });
  }
  return session;
}

function removeFromQueue(token: string): void {
  let index = waiting.indexOf(token);
  while (index >= 0) {
    waiting.splice(index, 1);
    index = waiting.indexOf(token);
  }
  const session = sessions.get(token);
  if (session) session.waiting = false;
}

function startMatch(blue: Session, red: Session): void {
  removeFromQueue(blue.token);
  removeFromQueue(red.token);
  const id = randomUUID();
  const state = createBattle({
    id,
    blueArmyId: blue.armyId!,
    redArmyId: red.armyId!,
    blueName: blue.name,
    redName: red.name,
    seed: randomInt(1, 0x7fffffff),
  });
  const match: Match = { id, state, players: { blue: blue.token, red: red.token }, processed: new Map(), chat: [], processedChat: new Map() };
  matches.set(id, match);
  blue.matchId = id;
  blue.side = "blue";
  red.matchId = id;
  red.side = "red";
  send(blue.socket, { type: "battle.started", matchId: id, side: "blue", state, chat: [] });
  send(red.socket, { type: "battle.started", matchId: id, side: "red", state, chat: [] });
}

function handleBattleChat(session: Session, message: Extract<ClientMessage, { type: "battle.chat.send" }>): void {
  const rejectChat = (code: string, error: string) => send(session.socket, { type: "battle.chat.rejected", requestId: message.requestId, code, message: error });
  const match = matches.get(message.matchId);
  if (!match || session.matchId !== match.id || !session.side || match.players[session.side] !== session.token) {
    rejectChat("NOT_IN_MATCH", "Чат боя недоступен для этой сессии.");
    return;
  }
  const duplicate = match.processedChat.get(message.requestId);
  if (duplicate) {
    send(session.socket, { type: "battle.chat", matchId: match.id, message: duplicate });
    return;
  }
  const text = typeof message.text === "string" ? message.text.replace(/\s+/g, " ").trim() : "";
  if (!text || text.length > 280) {
    rejectChat("INVALID_CHAT_MESSAGE", "Сообщение должно содержать от 1 до 280 символов.");
    return;
  }
  const chatMessage: BattleChatMessage = {
    id: randomUUID(),
    side: session.side,
    senderName: match.state.players[session.side].name,
    text,
    sentAt: Date.now(),
  };
  match.chat.push(chatMessage);
  if (match.chat.length > 100) match.chat.shift();
  match.processedChat.set(message.requestId, chatMessage);
  if (match.processedChat.size > 100) match.processedChat.delete(match.processedChat.keys().next().value!);
  const response: ServerMessage = { type: "battle.chat", matchId: match.id, message: chatMessage };
  send(sessions.get(match.players.blue)?.socket, response);
  send(sessions.get(match.players.red)?.socket, response);
}

function joinQueue(session: Session, armyId: string, playerName: string): void {
  if (!ARMY_BY_ID[armyId]) {
    reject(session, "UNKNOWN_ARMY", "Такого армейского пресета нет.");
    return;
  }
  if (session.matchId) {
    reject(session, "ALREADY_IN_BATTLE", "Сессия уже участвует в бою.");
    return;
  }
  session.armyId = armyId;
  session.name = playerName.trim().slice(0, 24) || "Странник";
  session.waiting = true;
  removeFromQueue(session.token);
  session.waiting = true;

  let opponent: Session | undefined;
  while (waiting.length > 0 && !opponent) {
    const token = waiting.shift()!;
    const candidate = sessions.get(token);
    if (candidate?.waiting && candidate.socket?.readyState === WebSocket.OPEN && !candidate.matchId && candidate.token !== session.token) opponent = candidate;
  }
  if (opponent) startMatch(opponent, session);
  else {
    waiting.push(session.token);
    send(session.socket, { type: "queue.waiting", armyId });
  }
}

function rateLimited(socket: LiveSocket): boolean {
  const now = Date.now();
  socket.commandTimes = socket.commandTimes.filter((time) => now - time < 1_000);
  socket.commandTimes.push(now);
  return socket.commandTimes.length > 20;
}

function handleBattleCommand(session: Session, message: Extract<ClientMessage, { type: "battle.command" }>): void {
  const match = matches.get(message.matchId);
  if (!match || session.matchId !== match.id || !session.side || match.players[session.side] !== session.token) {
    reject(session, "NOT_IN_MATCH", "Бой не найден или сессия не является его участником.", message.requestId);
    return;
  }
  const duplicate = match.processed.get(message.requestId);
  if (duplicate) {
    send(session.socket, duplicate);
    return;
  }
  if (!Number.isInteger(message.expectedRevision) || message.expectedRevision !== match.state.revision) {
    reject(session, "REVISION_MISMATCH", "Клиент отстал от боя; состояние обновлено.", message.requestId, match.state);
    return;
  }
  if (!isBattleCommand(message.command)) {
    reject(session, "INVALID_COMMAND", "Команда имеет неверный формат.", message.requestId);
    return;
  }

  const result = applyCommand(match.state, session.side, message.command);
  if (!result.ok) {
    reject(session, result.code ?? "ILLEGAL_ACTION", result.error ?? "Действие отклонено.", message.requestId, match.state);
    return;
  }
  match.state = result.state;
  const response: ServerMessage = {
    type: "battle.state",
    matchId: match.id,
    state: match.state,
    events: result.events,
    acceptedRequestId: message.requestId,
  };
  match.processed.set(message.requestId, response);
  if (match.processed.size > 100) match.processed.delete(match.processed.keys().next().value!);
  send(sessions.get(match.players.blue)?.socket, response);
  send(sessions.get(match.players.red)?.socket, response);
}

function parseMessage(data: WebSocket.RawData): ClientMessage | null {
  try {
    const value = JSON.parse(data.toString()) as unknown;
    if (!value || typeof value !== "object" || typeof (value as { type?: unknown }).type !== "string") return null;
    return value as ClientMessage;
  } catch {
    return null;
  }
}

const httpServer = createServer((request, response) => {
  if (request.url === "/health") {
    response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    response.end(JSON.stringify({ ok: true, contentVersion: CONTENT_VERSION, sessions: sessions.size, matches: matches.size }));
    return;
  }
  response.writeHead(404, { "content-type": "application/json" });
  response.end(JSON.stringify({ error: "not_found" }));
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024, perMessageDeflate: false });

httpServer.on("upgrade", (request, socket, head) => {
  if (request.url !== "/ws") {
    socket.destroy();
    return;
  }
  const origin = request.headers.origin;
  if (allowedOrigins.size > 0 && (!origin || !allowedOrigins.has(origin))) {
    socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
    socket.destroy();
    return;
  }
  wss.handleUpgrade(request, socket, head, (ws) => wss.emit("connection", ws, request));
});

wss.on("connection", (rawSocket) => {
  const socket = rawSocket as LiveSocket;
  socket.isAlive = true;
  socket.commandTimes = [];
  socket.on("pong", () => { socket.isAlive = true; });

  socket.on("message", (data) => {
    if (rateLimited(socket)) {
      socket.close(4008, "Слишком много команд");
      return;
    }
    const message = parseMessage(data);
    if (!message) {
      socket.close(4002, "Неверное сообщение");
      return;
    }
    let session = socket.sessionToken ? sessions.get(socket.sessionToken) : undefined;
    if (message.type === "hello") {
      attachSession(socket, typeof message.resumeToken === "string" && message.resumeToken.length < 128 ? message.resumeToken : undefined);
      return;
    }
    if (!session) {
      reject(undefined, "HELLO_REQUIRED", "Сначала требуется приветственное сообщение.");
      socket.close(4003, "hello required");
      return;
    }
    session.lastSeenAt = Date.now();

    if (message.type === "queue.join") {
      if (typeof message.armyId !== "string" || typeof message.playerName !== "string") return reject(session, "INVALID_QUEUE_REQUEST", "Не удалось войти в очередь.");
      joinQueue(session, message.armyId, message.playerName);
    } else if (message.type === "queue.leave") {
      removeFromQueue(session.token);
      send(socket, { type: "queue.left" });
    } else if (message.type === "battle.command") {
      if (typeof message.matchId !== "string" || typeof message.requestId !== "string" || message.requestId.length > 80) return reject(session, "INVALID_COMMAND", "Команда имеет неверный формат.");
      handleBattleCommand(session, message);
    } else if (message.type === "battle.chat.send") {
      if (typeof message.matchId !== "string" || typeof message.requestId !== "string" || message.requestId.length > 80) {
        send(socket, { type: "battle.chat.rejected", code: "INVALID_CHAT_MESSAGE", message: "Сообщение чата имеет неверный формат." });
        return;
      }
      handleBattleChat(session, message);
    } else if (message.type === "ping") {
      send(socket, { type: "pong", sentAt: Number(message.sentAt) || 0, serverAt: Date.now() });
    }
  });

  socket.on("close", () => {
    const session = socket.sessionToken ? sessions.get(socket.sessionToken) : undefined;
    if (!session || session.socket !== socket) return;
    session.socket = undefined;
    session.lastSeenAt = Date.now();
    if (session.matchId && session.side) {
      const match = matches.get(session.matchId);
      if (match) send(sessions.get(match.players[session.side === "blue" ? "red" : "blue"])?.socket, { type: "opponent.connection", connected: false });
    }
  });
});

const heartbeat = setInterval(() => {
  for (const client of wss.clients) {
    const socket = client as LiveSocket;
    if (!socket.isAlive) {
      socket.terminate();
      continue;
    }
    socket.isAlive = false;
    socket.ping();
  }
  const cutoff = Date.now() - 6 * 60 * 60 * 1000;
  for (const [token, session] of sessions) {
    if (!session.socket && session.lastSeenAt < cutoff) {
      removeFromQueue(token);
      sessions.delete(token);
    }
  }
}, 30_000);

wss.on("close", () => clearInterval(heartbeat));

httpServer.listen(PORT, HOST, () => {
  console.log(`Ironbound battle server listening on ${HOST}:${PORT}`);
});
