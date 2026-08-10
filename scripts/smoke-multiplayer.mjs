import WebSocket from "ws";

const url = process.env.IRONBOUND_WS_URL ?? "ws://127.0.0.1:8787/ws";
const clients = [];
let started = false;
let confirmations = 0;
let chatConfirmations = 0;

const timeout = setTimeout(() => fail(new Error("multiplayer smoke test timed out")), 8_000);

function fail(error) {
  clearTimeout(timeout);
  for (const client of clients) client.socket.close();
  console.error(error.message);
  process.exitCode = 1;
}

function maybeAct() {
  if (started || clients.some((client) => !client.battle)) return;
  started = true;
  const state = clients[0].battle.state;
  const active = state.stacks.find((stack) => stack.id === state.activeStackId);
  const actor = clients.find((client) => client.battle.side === active.side);
  clients[0].socket.send(JSON.stringify({
    type: "battle.chat.send",
    matchId: clients[0].battle.matchId,
    requestId: "smoke-chat-1",
    text: "Проверка боевого чата",
  }));
  actor.socket.send(JSON.stringify({
    type: "battle.command",
    matchId: actor.battle.matchId,
    requestId: "smoke-command-1",
    expectedRevision: state.revision,
    command: { type: "DEFEND", stackId: active.id },
  }));
}

function maybeFinish() {
  if (confirmations !== 2 || chatConfirmations !== 2) return;
  clearTimeout(timeout);
  for (const item of clients) item.socket.close();
  console.log("multiplayer smoke test passed: matchmaking + authoritative command + battle chat broadcast");
}

for (let index = 0; index < 2; index += 1) {
  const socket = new WebSocket(url);
  const client = { socket, battle: null };
  clients.push(client);
  socket.on("open", () => socket.send(JSON.stringify({ type: "hello" })));
  socket.on("message", (raw) => {
    const message = JSON.parse(raw.toString());
    if (message.type === "welcome") {
      socket.send(JSON.stringify({ type: "queue.join", armyId: index === 0 ? "dawn-vanguard" : "grove-covenant", playerName: `Smoke ${index + 1}` }));
    } else if (message.type === "battle.started") {
      client.battle = message;
      maybeAct();
    } else if (message.type === "battle.state") {
      if (message.state.revision !== 1 || message.acceptedRequestId !== "smoke-command-1") return fail(new Error("unexpected authoritative state"));
      confirmations += 1;
      maybeFinish();
    } else if (message.type === "battle.chat") {
      if (message.message.text !== "Проверка боевого чата" || message.message.senderName !== "Smoke 1") return fail(new Error("unexpected battle chat message"));
      chatConfirmations += 1;
      maybeFinish();
    } else if (message.type === "battle.rejected") {
      fail(new Error(`${message.code}: ${message.message}`));
    } else if (message.type === "battle.chat.rejected") {
      fail(new Error(`${message.code}: ${message.message}`));
    }
  });
  socket.on("error", fail);
}
