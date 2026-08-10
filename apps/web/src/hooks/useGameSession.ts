import { useCallback, useEffect, useRef, useState } from "react";
import {
  ARMIES,
  CREATURES,
  SPELLS,
  activeStack,
  applyCommand,
  createBattle,
  getAttackPreview,
  getReachableHexes,
  hexDistance,
  type BattleCommand,
  type BattleChatMessage,
  type BattleEvent,
  type BattleState,
  type ClientMessage,
  type ServerMessage,
  type Side,
} from "@ironbound/game";

export type SessionMode = "practice" | "online" | null;
export type ConnectionState = "connecting" | "online" | "offline";

const WS_URL = import.meta.env.VITE_WS_URL || `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}/ws`;
const RESUME_KEY = "ironbound.resume-token";

function chooseAiCommand(state: BattleState): BattleCommand | null {
  const acting = activeStack(state);
  if (!acting || acting.side !== "red") return null;
  const player = state.players.red;
  const enemies = state.stacks.filter((stack) => stack.side === "blue" && stack.count > 0);

  if (!player.castThisRound) {
    const damageSpell = player.spellbook.find((id) => id === "fire-lance" || id === "frost-ring");
    if (damageSpell && player.mana >= SPELLS[damageSpell].cost) {
      const target = [...enemies].sort((a, b) => b.count * CREATURES[b.creatureId]!.value - a.count * CREATURES[a.creatureId]!.value)[0];
      if (target) return damageSpell === "frost-ring"
        ? { type: "CAST", spellId: damageSpell, targetHex: target.position }
        : { type: "CAST", spellId: damageSpell, targetStackId: target.id };
    }
  }

  const attackable = enemies
    .map((target) => ({ target, preview: getAttackPreview(state, acting.id, target.id) }))
    .filter((item) => item.preview)
    .sort((a, b) => (b.preview!.maxKills - a.preview!.maxKills) || (a.target.count - b.target.count));
  if (attackable[0]) return { type: "ATTACK", stackId: acting.id, targetId: attackable[0].target.id };

  const reachable = getReachableHexes(state, acting.id);
  const destination = reachable
    .map((hex) => ({ hex, distance: Math.min(...enemies.map((enemy) => hexDistance(hex, enemy.position))) }))
    .sort((a, b) => a.distance - b.distance || b.hex.x - a.hex.x)[0]?.hex;
  return destination ? { type: "MOVE", stackId: acting.id, to: destination } : { type: "DEFEND", stackId: acting.id };
}

export function useGameSession() {
  const [mode, setMode] = useState<SessionMode>(null);
  const [connection, setConnection] = useState<ConnectionState>("connecting");
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [side, setSide] = useState<Side>("blue");
  const [matchId, setMatchId] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastEvents, setLastEvents] = useState<BattleEvent[]>([]);
  const [chatMessages, setChatMessages] = useState<BattleChatMessage[]>([]);
  const [opponentConnected, setOpponentConnected] = useState(true);
  const socketRef = useRef<WebSocket | null>(null);
  const welcomeRef = useRef(false);
  const queuedRequestRef = useRef<{ armyId: string; playerName: string } | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const manuallyClosedRef = useRef(false);
  const battleRef = useRef<BattleState | null>(null);
  const pendingRef = useRef(false);

  useEffect(() => { battleRef.current = battle; }, [battle]);

  const handleServerMessage = useCallback((message: ServerMessage) => {
    if (message.type === "welcome") {
      localStorage.setItem(RESUME_KEY, message.resumeToken);
      welcomeRef.current = true;
      setConnection("online");
      const queued = queuedRequestRef.current;
      if (queued && socketRef.current?.readyState === WebSocket.OPEN) {
        const request: ClientMessage = { type: "queue.join", ...queued };
        socketRef.current.send(JSON.stringify(request));
      }
    } else if (message.type === "queue.waiting") {
      setWaiting(true);
      setMode("online");
    } else if (message.type === "queue.left") {
      setWaiting(false);
      queuedRequestRef.current = null;
    } else if (message.type === "battle.started") {
      setMode("online");
      setWaiting(false);
      battleRef.current = message.state;
      pendingRef.current = false;
      setBattle(message.state);
      setSide(message.side);
      setMatchId(message.matchId);
      setPending(false);
      setOpponentConnected(true);
      setChatMessages(message.chat ?? []);
      queuedRequestRef.current = null;
    } else if (message.type === "battle.state") {
      battleRef.current = message.state;
      pendingRef.current = false;
      setBattle(message.state);
      setLastEvents(message.events);
      setPending(false);
    } else if (message.type === "battle.rejected") {
      if (message.state) {
        battleRef.current = message.state;
        setBattle(message.state);
      }
      pendingRef.current = false;
      setPending(false);
      setNotice(message.message);
    } else if (message.type === "battle.chat") {
      setChatMessages((current) => current.some((item) => item.id === message.message.id) ? current : [...current, message.message].slice(-100));
    } else if (message.type === "battle.chat.rejected") {
      setNotice(message.message);
    } else if (message.type === "opponent.connection") {
      setOpponentConnected(message.connected);
      setNotice(message.connected ? "Соперник вернулся в бой." : "Связь с соперником прервана — ждём переподключения.");
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    const connect = () => {
      if (disposed || manuallyClosedRef.current) return;
      setConnection("connecting");
      welcomeRef.current = false;
      const socket = new WebSocket(WS_URL);
      socketRef.current = socket;
      socket.addEventListener("open", () => {
        const hello: ClientMessage = { type: "hello", resumeToken: localStorage.getItem(RESUME_KEY) ?? undefined };
        socket.send(JSON.stringify(hello));
      });
      socket.addEventListener("message", (event) => {
        try { handleServerMessage(JSON.parse(String(event.data)) as ServerMessage); } catch { setNotice("Сервер прислал нечитаемый ответ."); }
      });
      socket.addEventListener("close", () => {
        welcomeRef.current = false;
        setConnection("offline");
        if (!disposed && !manuallyClosedRef.current) reconnectTimerRef.current = window.setTimeout(connect, 1800);
      });
      socket.addEventListener("error", () => setConnection("offline"));
    };
    connect();
    return () => {
      disposed = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      socketRef.current?.close();
    };
  }, [handleServerMessage]);

  useEffect(() => {
    if (mode !== "practice" || !battle || battle.winner || activeStack(battle)?.side !== "red") return;
    const timer = window.setTimeout(() => {
      const current = battleRef.current;
      if (!current || activeStack(current)?.side !== "red" || current.winner) return;
      const command = chooseAiCommand(current);
      if (!command) return;
      const result = applyCommand(current, "red", command);
      if (result.ok) {
        battleRef.current = result.state;
        setLastEvents(result.events);
        setBattle(result.state);
      }
    }, 620);
    return () => window.clearTimeout(timer);
  }, [battle, mode]);

  const startPractice = useCallback((armyId: string, playerName: string) => {
    const ownIndex = Math.max(0, ARMIES.findIndex((army) => army.id === armyId));
    const opponent = ARMIES[(ownIndex + 1 + Math.floor(Math.random() * (ARMIES.length - 1))) % ARMIES.length]!;
    const state = createBattle({
      blueArmyId: armyId,
      redArmyId: opponent.id === armyId ? ARMIES[(ownIndex + 1) % ARMIES.length]!.id : opponent.id,
      blueName: playerName,
      redName: "Тактик ИИ",
      seed: Date.now() & 0x7fffffff,
    });
    battleRef.current = state;
    pendingRef.current = false;
    setMode("practice");
    setSide("blue");
    setBattle(state);
    setPending(false);
    setLastEvents([]);
    setChatMessages([]);
    setNotice("Тренировочный бой начался.");
  }, []);

  const startOnline = useCallback((armyId: string, playerName: string) => {
    queuedRequestRef.current = { armyId, playerName };
    setMode("online");
    setWaiting(true);
    if (socketRef.current?.readyState === WebSocket.OPEN && welcomeRef.current) {
      const message: ClientMessage = { type: "queue.join", armyId, playerName };
      socketRef.current.send(JSON.stringify(message));
    }
  }, []);

  const cancelQueue = useCallback(() => {
    queuedRequestRef.current = null;
    setWaiting(false);
    setMode(null);
    if (socketRef.current?.readyState === WebSocket.OPEN) socketRef.current.send(JSON.stringify({ type: "queue.leave" } satisfies ClientMessage));
  }, []);

  const dispatch = useCallback((command: BattleCommand) => {
    const current = battleRef.current;
    if (!current || pendingRef.current) return false;
    if (mode === "practice") {
      const result = applyCommand(current, side, command);
      if (!result.ok) {
        setNotice(result.error ?? "Действие невозможно.");
        return false;
      }
      battleRef.current = result.state;
      setLastEvents(result.events);
      setBattle(result.state);
      return true;
    }
    if (!matchId || socketRef.current?.readyState !== WebSocket.OPEN) {
      setNotice("Нет связи с сервером. Команда не отправлена.");
      return false;
    }
    const requestId = crypto.randomUUID();
    const message: ClientMessage = { type: "battle.command", matchId, requestId, expectedRevision: current.revision, command };
    pendingRef.current = true;
    socketRef.current.send(JSON.stringify(message));
    setPending(true);
    return true;
  }, [matchId, mode, side]);

  const sendChat = useCallback((text: string) => {
    const cleanText = text.replace(/\s+/g, " ").trim().slice(0, 280);
    const current = battleRef.current;
    if (!current || !cleanText) return false;
    if (mode === "practice") {
      setChatMessages((messages) => [...messages, {
        id: crypto.randomUUID(),
        side,
        senderName: current.players[side].name,
        text: cleanText,
        sentAt: Date.now(),
      }].slice(-100));
      return true;
    }
    if (!matchId || socketRef.current?.readyState !== WebSocket.OPEN) {
      setNotice("Нет связи с сервером. Сообщение не отправлено.");
      return false;
    }
    const message: ClientMessage = { type: "battle.chat.send", matchId, requestId: crypto.randomUUID(), text: cleanText };
    socketRef.current.send(JSON.stringify(message));
    return true;
  }, [matchId, mode, side]);

  const leaveBattle = useCallback(() => {
    battleRef.current = null;
    pendingRef.current = false;
    setBattle(null);
    setMode(null);
    setWaiting(false);
    setPending(false);
    setMatchId(null);
    setLastEvents([]);
    setChatMessages([]);
    if (mode === "online") {
      localStorage.removeItem(RESUME_KEY);
      window.location.reload();
    }
  }, [mode]);

  const clearNotice = useCallback(() => setNotice(null), []);

  return {
    mode,
    connection,
    battle,
    side,
    waiting,
    pending,
    notice,
    lastEvents,
    chatMessages,
    opponentConnected,
    startPractice,
    startOnline,
    cancelQueue,
    dispatch,
    sendChat,
    leaveBattle,
    clearNotice,
  };
}
