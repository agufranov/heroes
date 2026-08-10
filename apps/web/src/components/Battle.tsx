import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ARMY_BY_ID,
  BOARD_COLS,
  BOARD_ROWS,
  CREATURES,
  SPELLS,
  activeStack,
  getAttackPreview,
  getReachableHexes,
  getStacksInArea,
  hexKey,
  stackAt,
  type BattleCommand,
  type BattleChatMessage,
  type BattleEvent,
  type BattlePlayer,
  type BattleState,
  type Hex,
  type Side,
  type SpellId,
  type StackState,
} from "@ironbound/game";
import {
  BookOpen, ChevronLeft, CircleDot, Clock3, Flag, Heart, Hourglass, Info, Menu, MessagesSquare, MessageSquareText,
  Send, Shield, ShieldCheck, Sparkles, Swords, Volume2, VolumeX, Wifi, WifiOff, X, Zap,
} from "lucide-react";
import battlefieldImage from "../assets/battlefield-valley.png";
import { playBattleConclusion, playCombatTheme, stopMusic, useAudioMuted, type BattleConclusion } from "../audio/gameAudio";
import type { ConnectionState, SessionMode } from "../hooks/useGameSession";
import { ConfirmDialog } from "./ConfirmDialog";
import { UnitSprite } from "./UnitSprite";

interface BattleProps {
  battle: BattleState;
  side: Side;
  mode: SessionMode;
  connection: ConnectionState;
  pending: boolean;
  opponentConnected: boolean;
  lastEvents: BattleEvent[];
  chatMessages: BattleChatMessage[];
  onCommand: (command: BattleCommand) => boolean;
  onSendChat: (text: string) => boolean;
  onExit: () => void;
}

const HEX_WIDTH_PERCENT = 200 / 31;
const HEX_HEIGHT_PERCENT = 100 / 7;
const HEX_ROW_STEP_PERCENT = 75 / 7;

function hexStyle(hex: Hex): CSSProperties {
  return {
    left: `${(hex.x + (hex.y % 2) * 0.5) * HEX_WIDTH_PERCENT}%`,
    top: `${hex.y * HEX_ROW_STEP_PERCENT}%`,
    width: `${HEX_WIDTH_PERCENT}%`,
    height: `${HEX_HEIGHT_PERCENT}%`,
  };
}

function gridPolygon(hex: Hex): string {
  const left = hex.x * 2 + (hex.y % 2);
  const top = hex.y * 3;
  return `${left + 1},${top} ${left + 2},${top + 1} ${left + 2},${top + 3} ${left + 1},${top + 4} ${left},${top + 3} ${left},${top + 1}`;
}

function sideName(side: Side): string {
  return side === "blue" ? "Синее знамя" : "Красное знамя";
}

function UnitMedallion({ stack, active = false, compact = false }: { stack: StackState; active?: boolean; compact?: boolean }) {
  const unit = CREATURES[stack.creatureId]!;
  return (
    <span className={`unit-medallion side-${stack.side} ${active ? "is-active" : ""} ${compact ? "is-compact" : ""}`} title={`${unit.name}: ${stack.count}`}>
      <UnitSprite creatureId={stack.creatureId} variant={compact ? "compact" : "medallion"} facing={stack.side === "red" ? "left" : "right"} />
      {!compact && <b>{stack.count}</b>}
    </span>
  );
}

function PlayerPanel({ player, state, panelSide, activeId, onInspect }: { player: BattlePlayer; state: BattleState; panelSide: "left" | "right"; activeId: string | null; onInspect: (id: string) => void }) {
  const army = ARMY_BY_ID[player.armyId]!;
  const stacks = state.stacks.filter((stack) => stack.side === player.side);
  const alive = stacks.filter((stack) => stack.count > 0).length;
  return (
    <aside className={`player-panel player-panel--${panelSide}`} style={{ "--faction": army.color, "--accent": army.accent } as CSSProperties}>
      <div className="player-panel__flag"><span>{army.emblem}</span><i /></div>
      <div className="player-panel__identity">
        <small>{sideName(player.side)} · {alive}/4 отряда</small>
        <strong>{player.name}</strong>
        <span>{army.hero.title}</span>
      </div>
      <div className="hero-mana" title="Мана героя"><Sparkles size={14} /><span>{player.mana}</span><small>/{player.maxMana}</small></div>
      <div className="side-roster">
        {stacks.map((stack) => {
          const unit = CREATURES[stack.creatureId]!;
          const percentage = stack.count <= 0 ? 0 : Math.max(4, Math.round(((stack.count - 1) * unit.hp + stack.hpTop) / (stack.initialCount * unit.hp) * 100));
          return (
            <button key={stack.id} className={`side-stack ${activeId === stack.id ? "is-active" : ""} ${stack.count <= 0 ? "is-dead" : ""}`} onClick={() => onInspect(stack.id)}>
              <UnitMedallion stack={stack} compact />
              <span className="side-stack__copy"><strong>{unit.name}</strong><small>{stack.count > 0 ? `${stack.count} существ` : "повержены"}</small><i><b style={{ width: `${percentage}%` }} /></i></span>
              <span className="side-stack__count">{stack.count}</span>
            </button>
          );
        })}
      </div>
      <div className="player-panel__footer"><ShieldCheck size={14} /><span>{ARMY_BY_ID[player.armyId]!.name}</span></div>
    </aside>
  );
}

function Spellbook({ battle, side, onChoose, onClose }: { battle: BattleState; side: Side; onChoose: (id: SpellId) => void; onClose: () => void }) {
  const player = battle.players[side];
  return (
    <div className="modal-layer" role="dialog" aria-modal="true" aria-label="Книга заклинаний">
      <div className="spellbook">
        <button className="modal-close" onClick={onClose} aria-label="Закрыть книгу"><X size={19} /></button>
        <div className="spellbook__spine" />
        <section className="spellbook__page spellbook__page--left">
          <p className="eyebrow">КНИГА ЗАКЛИНАНИЙ</p>
          <h2>{ARMY_BY_ID[player.armyId]!.hero.name}</h2>
          <p>Герой может применить одно заклинание за раунд. Оно не завершает ход активного отряда.</p>
          <div className="mana-well"><Sparkles size={21} /><strong>{player.mana}</strong><span>маны осталось</span></div>
          <div className="spell-rule"><span>СИЛА МАГИИ</span><b>{player.spellPower}</b></div>
          <div className="spell-rule"><span>В ЭТОМ РАУНДЕ</span><b>{player.castThisRound ? "использовано" : "готово"}</b></div>
        </section>
        <section className="spellbook__page spellbook__page--right">
          <div className="spellbook__heading"><span>Доступные чары</span><small>Выберите заклинание, затем цель на поле</small></div>
          <div className="spell-grid">
            {player.spellbook.map((id) => {
              const spell = SPELLS[id];
              const disabled = player.castThisRound || player.mana < spell.cost;
              return (
                <button key={id} disabled={disabled} className="spell-card" onClick={() => onChoose(id)}>
                  <span className="spell-card__icon">{spell.glyph}</span>
                  <span className="spell-card__copy"><small>{spell.school}</small><strong>{spell.name}</strong><span>{spell.description}</span><em>{spell.formula}</em></span>
                  <span className="spell-cost"><Sparkles size={11} /> {spell.cost}</span>
                </button>
              );
            })}
          </div>
          {player.castThisRound && <p className="spell-warning">Герой уже колдовал в этом раунде.</p>}
        </section>
      </div>
    </div>
  );
}

function DetailsCard({ stack, onClose }: { stack: StackState; onClose: () => void }) {
  const unit = CREATURES[stack.creatureId]!;
  const hp = stack.count > 0 ? (stack.count - 1) * unit.hp + stack.hpTop : 0;
  return (
    <div className="details-card">
      <button onClick={onClose} aria-label="Закрыть"><X size={15} /></button>
      <div className="details-card__head"><UnitMedallion stack={stack} /><div><small>УРОВЕНЬ {unit.tier}</small><strong>{unit.name}</strong><span>{unit.ability}</span></div></div>
      <div className="details-stats">
        <span><small>АТАКА</small><b>{unit.attack}</b></span><span><small>ЗАЩИТА</small><b>{unit.defense}</b></span>
        <span><small>УРОН</small><b>{unit.minDamage}–{unit.maxDamage}</b></span><span><small>СКОРОСТЬ</small><b>{unit.speed}</b></span>
        <span><small>ЗДОРОВЬЕ</small><b>{hp}</b></span><span><small>В СТЕКЕ</small><b>{stack.count}</b></span>
      </div>
      {stack.effects.length > 0 && <div className="effect-list">{stack.effects.map((effect) => <span key={effect.kind}>{effect.kind === "haste" ? "➳ Порыв" : effect.kind === "shield" ? "⬢ Каменная кожа" : effect.kind} · {effect.rounds}</span>)}</div>}
    </div>
  );
}

function BattleChat({ messages, side, localOnly, onSend, onClose }: {
  messages: BattleChatMessage[];
  side: Side;
  localOnly: boolean;
  onSend: (text: string) => boolean;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const messageList = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messageList.current?.scrollTo({ top: messageList.current.scrollHeight });
  }, [messages]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (onSend(text)) setText("");
  };

  return (
    <section className="battle-chat" aria-label="Чат боя">
      <header><div><strong>ЧАТ БОЯ</strong>{localOnly && <span>локальные заметки</span>}</div><button onClick={onClose} aria-label="Закрыть чат"><X size={15} /></button></header>
      <div ref={messageList} className="battle-chat__messages" aria-live="polite">
        {messages.length === 0 && <p className="battle-chat__empty">Здесь пока тихо. Напишите первое сообщение.</p>}
        {messages.map((message) => (
          <article key={message.id} className={message.side === side ? "is-own" : ""}>
            <div><strong>{message.senderName}</strong><time dateTime={new Date(message.sentAt).toISOString()}>{new Date(message.sentAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}</time></div>
            <p>{message.text}</p>
          </article>
        ))}
      </div>
      <form onSubmit={submit}>
        <input value={text} onChange={(event) => setText(event.target.value)} maxLength={280} placeholder={localOnly ? "Оставить заметку…" : "Сообщение сопернику…"} aria-label="Сообщение" />
        <button disabled={!text.trim()} aria-label="Отправить сообщение"><Send size={18} /></button>
      </form>
    </section>
  );
}

export function Battle({ battle, side, mode, connection, pending, opponentConnected, lastEvents, chatMessages, onCommand, onSendChat, onExit }: BattleProps) {
  const [hoveredHex, setHoveredHex] = useState<Hex | null>(null);
  const [hoveredStackId, setHoveredStackId] = useState<string | null>(null);
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [spellbookOpen, setSpellbookOpen] = useState(false);
  const [targetingSpell, setTargetingSpell] = useState<SpellId | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [exitIntent, setExitIntent] = useState<Extract<BattleConclusion, "retreat" | "surrender"> | null>(null);
  const requestedConclusion = useRef<Extract<BattleConclusion, "retreat" | "surrender"> | null>(null);
  const [audioMuted, toggleAudio] = useAudioMuted();
  const acting = activeStack(battle);
  const myTurn = !!acting && acting.side === side && !battle.winner;
  const canAct = myTurn && !pending && (mode === "practice" || connection === "online");
  const reachable = useMemo(() => new Set(canAct && acting ? getReachableHexes(battle, acting.id).map(hexKey) : []), [acting, battle, canAct]);
  const inspected = battle.stacks.find((stack) => stack.id === inspectedId);
  const hoverPreview = acting && hoveredStackId ? getAttackPreview(battle, acting.id, hoveredStackId) : null;
  const currentSpell = targetingSpell ? SPELLS[targetingSpell] : null;
  const areaIds = useMemo(() => targetingSpell === "frost-ring" && hoveredHex ? new Set(getStacksInArea(battle, hoveredHex, 1).map((stack) => stack.id)) : new Set<string>(), [battle, hoveredHex, targetingSpell]);
  const latestDamage = new Map(lastEvents.filter((event): event is Extract<BattleEvent, { type: "damage" }> => event.type === "damage").map((event) => [event.targetId, event]));

  useEffect(() => {
    playCombatTheme();
    return stopMusic;
  }, []);

  useEffect(() => {
    const victory = lastEvents.find((event): event is Extract<BattleEvent, { type: "victory" }> => event.type === "victory");
    if (!victory) return;
    const conclusion = victory.side === side ? "victory" : requestedConclusion.current ?? "defeat";
    requestedConclusion.current = null;
    playBattleConclusion(conclusion);
  }, [lastEvents, side]);

  const closeExitDialog = useCallback(() => setExitIntent(null), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (exitIntent) {
          setExitIntent(null);
          return;
        }
        if (chatOpen) { setChatOpen(false); return; }
        if (logOpen) { setLogOpen(false); return; }
        setSpellbookOpen(false);
        setTargetingSpell(null);
        setInspectedId(null);
        return;
      }

      const target = event.target instanceof Element ? event.target : null;
      if (event.repeat || target?.closest("button, input, textarea, select, [contenteditable='true']") || !canAct || !acting || spellbookOpen || exitIntent) return;

      if (event.code === "KeyW") {
        event.preventDefault();
        onCommand({ type: "WAIT", stackId: acting.id });
      } else if (event.code === "KeyD" || event.code === "Space") {
        event.preventDefault();
        onCommand({ type: "DEFEND", stackId: acting.id });
      } else if (event.code === "KeyS") {
        event.preventDefault();
        setSpellbookOpen(true);
      } else if (event.code === "KeyI") {
        event.preventDefault();
        setInspectedId(acting.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [acting, canAct, chatOpen, exitIntent, logOpen, onCommand, spellbookOpen]);

  const chooseSpell = (id: SpellId) => {
    setSpellbookOpen(false);
    setTargetingSpell(id);
  };

  const clickHex = (hex: Hex, stack: StackState | undefined) => {
    if (targetingSpell && currentSpell && canAct) {
      const valid = currentSpell.target === "hex" || (stack && ((currentSpell.target === "ally" && stack.side === side) || (currentSpell.target === "enemy" && stack.side !== side)));
      if (!valid) return;
      const sent = onCommand(currentSpell.target === "hex"
        ? { type: "CAST", spellId: targetingSpell, targetHex: hex }
        : { type: "CAST", spellId: targetingSpell, targetStackId: stack!.id });
      if (sent) setTargetingSpell(null);
      return;
    }
    if (stack) {
      if (canAct && acting && stack.side !== side && getAttackPreview(battle, acting.id, stack.id)) onCommand({ type: "ATTACK", stackId: acting.id, targetId: stack.id });
      else setInspectedId(stack.id);
      return;
    }
    if (canAct && acting && reachable.has(hexKey(hex))) onCommand({ type: "MOVE", stackId: acting.id, to: hex });
  };

  const tiles: Hex[] = [];
  for (let y = 0; y < BOARD_ROWS; y += 1) for (let x = 0; x < BOARD_COLS; x += 1) tiles.push({ x, y });

  const queue = battle.queue.map((id) => battle.stacks.find((stack) => stack.id === id)).filter(Boolean) as StackState[];
  const confirmExit = () => {
    if (!exitIntent) return;
    if (onCommand({ type: "SURRENDER" })) requestedConclusion.current = exitIntent;
    setExitIntent(null);
  };

  return (
    <main className="battle-shell">
      <header className="battle-topbar">
        <button className="battle-brand" onClick={() => battle.winner ? onExit() : setExitIntent("retreat")}><ChevronLeft size={17} /><span className="brand__mark"><Swords size={18} /></span><strong>IRONBOUND</strong></button>
        <div className="round-plaque"><small>РАУНД</small><strong>{battle.round}</strong></div>
        <div className="turn-queue" aria-label="Очередь хода">
          <span>ОЧЕРЕДЬ</span>
          {queue.slice(0, 9).map((stack, index) => <div key={`${stack.id}-${index}`} className={index === 0 ? "current" : ""}><UnitMedallion stack={stack} compact />{index === 0 && <i />}</div>)}
        </div>
        <div className={`turn-status side-${acting?.side ?? "blue"}`}>
          <CircleDot size={14} /><span>{battle.winner ? "БОЙ ЗАВЕРШЁН" : myTurn ? "ВАШ ХОД" : mode === "practice" ? "ТАКТИК РАЗМЫШЛЯЕТ" : "ХОД СОПЕРНИКА"}</span>
        </div>
        <div className="battle-network" title={mode === "practice" ? "Локальная тренировка" : "Состояние подключения"}>
          {mode === "practice" ? <Zap size={15} /> : connection === "online" ? <Wifi size={15} /> : <WifiOff size={15} />}
          <span>{mode === "practice" ? "локально" : connection === "online" ? "связь стабильна" : "нет связи"}</span>
        </div>
        <button className="topbar-icon" onClick={toggleAudio} aria-pressed={audioMuted} aria-label={audioMuted ? "Включить музыку" : "Выключить музыку"} title={audioMuted ? "Включить музыку" : "Выключить музыку"}>{audioMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}</button><button className="topbar-icon"><Menu size={18} /></button>
      </header>

      <section className="battle-layout">
        <PlayerPanel player={battle.players.blue} state={battle} panelSide="left" activeId={battle.activeStackId} onInspect={setInspectedId} />
        <div className="battle-center">
          <div className="battlefield-frame">
            <div className="battlefield-corner corner-tl" /><div className="battlefield-corner corner-tr" /><div className="battlefield-corner corner-bl" /><div className="battlefield-corner corner-br" />
            <div className="battlefield" style={{ backgroundImage: `linear-gradient(rgba(26,36,21,.07), rgba(23,28,15,.18)), url(${battlefieldImage})` }}>
              <div className="battlefield-vignette" />
              <div className="battle-grid">
                <svg className="battle-grid__lines" viewBox="0 0 31 28" preserveAspectRatio="none" aria-hidden="true">
                  {tiles.map((hex) => <polygon key={hexKey(hex)} points={gridPolygon(hex)} vectorEffect="non-scaling-stroke" />)}
                </svg>
                {tiles.map((hex) => {
                  const stack = stackAt(battle, hex);
                  const isReachable = !stack && reachable.has(hexKey(hex));
                  const isActive = stack?.id === battle.activeStackId;
                  const isEnemyTarget = !!stack && stack.side !== side && !!acting && !!getAttackPreview(battle, acting.id, stack.id) && canAct;
                  const spellValid = !!currentSpell && (currentSpell.target === "hex" || (!!stack && (currentSpell.target === "ally" ? stack.side === side : stack.side !== side)));
                  const inArea = !!stack && areaIds.has(stack.id);
                  return (
                    <div
                      key={hexKey(hex)}
                      className={`battle-hex ${isReachable ? "is-reachable" : ""} ${isActive ? "is-active" : ""} ${isEnemyTarget ? "is-enemy-target" : ""} ${spellValid && canAct ? "is-spell-target" : ""} ${inArea ? "is-area-hit" : ""}`}
                      style={hexStyle(hex)}
                      onMouseEnter={() => { setHoveredHex(hex); setHoveredStackId(stack?.id ?? null); }}
                      onMouseLeave={() => { setHoveredHex(null); setHoveredStackId(null); }}
                    >
                      <button className="hex-hitbox" onClick={() => clickHex(hex, stack)} aria-label={stack ? `${CREATURES[stack.creatureId]!.name}, ${stack.count}` : `Клетка ${hex.x + 1}:${hex.y + 1}`} />
                      {isReachable && <span className="reach-dot" />}
                    </div>
                  );
                })}
                <div className="battle-unit-layer" aria-hidden="true">
                  {battle.stacks.filter((stack) => stack.count > 0).map((stack) => {
                    const isActive = stack.id === battle.activeStackId;
                    const damage = latestDamage.get(stack.id);
                    return (
                      <div
                        key={stack.id}
                        data-stack-id={stack.id}
                        className="field-stack-anchor"
                        style={{ ...hexStyle(stack.position), zIndex: 10 + stack.position.y }}
                      >
                        <div className={`field-stack side-${stack.side} ${isActive ? "is-active" : ""} ${pending && isActive ? "is-pending" : ""}`}>
                          <span className="field-stack__shadow" />
                          <span className="field-stack__figure"><UnitSprite creatureId={stack.creatureId} variant="field" facing={stack.side === "red" ? "left" : "right"} /></span>
                          <span className="field-stack__base" />
                          <b className="field-stack__count">{stack.count}</b>
                          {stack.effects.length > 0 && <span className="field-stack__effects">{stack.effects.map((effect) => effect.kind === "haste" ? "➳" : effect.kind === "shield" ? "⬢" : "•").join("")}</span>}
                          {damage && <span key={`${battle.revision}-${stack.id}`} className="damage-float">−{damage.amount}{damage.killed > 0 && <small> · {damage.killed}☠</small>}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              {targetingSpell && <div className="targeting-banner"><Sparkles size={15} /><span>«{SPELLS[targetingSpell].name}»</span><small>Выберите {SPELLS[targetingSpell].target === "ally" ? "союзника" : SPELLS[targetingSpell].target === "enemy" ? "врага" : "центр области"}</small><button onClick={() => setTargetingSpell(null)}><X size={15} /></button></div>}
              {!opponentConnected && mode === "online" && <div className="reconnect-banner"><WifiOff size={17} /><span>Соперник переподключается…</span></div>}
              {pending && <div className="server-pending"><span /><small>Сервер подтверждает ход</small></div>}
            </div>
          </div>

          <div className="battle-hintbar">
            {hoverPreview && hoveredStackId ? (
              <><Swords size={16} /><span>{hoverPreview.ranged ? "Выстрел" : "Атака"}: <strong>{hoverPreview.min}–{hoverPreview.max} урона</strong></span><i /><span>потери: <strong>{hoverPreview.minKills}–{hoverPreview.maxKills}</strong></span></>
            ) : acting ? (
              <><Info size={15} /><span>{canAct ? "Выберите подсвеченную клетку или вражеский отряд" : `Ход: ${CREATURES[acting.creatureId]!.plural}`}</span><i /><span>W/Ц — ждать · D/В — защита · S/Ы — магия · I/Ш — сведения</span></>
            ) : <span>Бой завершён</span>}
          </div>
        </div>
        <PlayerPanel player={battle.players.red} state={battle} panelSide="right" activeId={battle.activeStackId} onInspect={setInspectedId} />
      </section>

      <footer className="action-dock">
        <div className="active-unit-card">
          {acting ? <><UnitMedallion stack={acting} active /><div><small>СЕЙЧАС ХОДИТ</small><strong>{CREATURES[acting.creatureId]!.name}</strong><span><Heart size={12} /> {acting.hpTop}/{CREATURES[acting.creatureId]!.hp} · ⚔ {CREATURES[acting.creatureId]!.attack} · ◆ {CREATURES[acting.creatureId]!.defense}</span></div></> : <span>Бой окончен</span>}
        </div>
        <div className="dock-actions">
          <button disabled={!canAct || !acting || acting.waited} onClick={() => acting && onCommand({ type: "WAIT", stackId: acting.id })}><Hourglass size={21} /><span>Ждать<kbd>W / Ц</kbd></span></button>
          <button disabled={!canAct || !acting} onClick={() => acting && onCommand({ type: "DEFEND", stackId: acting.id })}><Shield size={22} /><span>Защита<kbd>D / В</kbd></span></button>
          <button className="spellbook-button" disabled={!canAct} onClick={() => setSpellbookOpen(true)}><BookOpen size={24} /><span>Заклинания<kbd>S / Ы</kbd></span><b>{battle.players[side].mana}</b></button>
          <button onClick={() => acting && setInspectedId(acting.id)}><Info size={21} /><span>Сведения<kbd>I / Ш</kbd></span></button>
        </div>
        <div className="dock-secondary">
          <button className={chatOpen ? "is-active" : ""} onClick={() => { setChatOpen((value) => !value); setLogOpen(false); }}><MessagesSquare size={19} /><span>Чат</span></button>
          <button className={logOpen ? "is-active" : ""} onClick={() => { setLogOpen((value) => !value); setChatOpen(false); }}><MessageSquareText size={19} /><span>Журнал</span></button>
          <button onClick={() => setExitIntent("surrender")}><Flag size={19} /><span>Сдаться</span></button>
        </div>
      </footer>

      {inspected && <DetailsCard stack={inspected} onClose={() => setInspectedId(null)} />}
      {logOpen && <div className="battle-log"><div><strong>ЖУРНАЛ БОЯ</strong><button onClick={() => setLogOpen(false)}><X size={15} /></button></div>{[...battle.log].reverse().map((line, index) => <p key={`${index}-${line}`}>{line}</p>)}</div>}
      {chatOpen && <BattleChat messages={chatMessages} side={side} localOnly={mode === "practice"} onSend={onSendChat} onClose={() => setChatOpen(false)} />}
      {spellbookOpen && <Spellbook battle={battle} side={side} onChoose={chooseSpell} onClose={() => setSpellbookOpen(false)} />}
      <ConfirmDialog
        open={exitIntent !== null}
        eyebrow={exitIntent === "retreat" ? "ОТСТУПЛЕНИЕ" : "ПРИЗНАТЬ ПОРАЖЕНИЕ"}
        title={exitIntent === "retreat" ? "Покинуть поле боя?" : "Сдаться противнику?"}
        description={exitIntent === "retreat"
          ? "Ваша армия отступит, а победа будет присуждена противнику. Этот бой продолжить уже не получится."
          : "Сервер завершит бой и признает армию противника победителем. Отменить сдачу после подтверждения нельзя."}
        confirmLabel={exitIntent === "retreat" ? "Отступить" : "Сдаться"}
        icon={exitIntent === "retreat" ? <ChevronLeft size={31} /> : <Flag size={31} />}
        onCancel={closeExitDialog}
        onConfirm={confirmExit}
      />
      {battle.winner && (
        <div className="modal-layer result-layer" role="dialog" aria-modal="true">
          <div className={`result-card ${battle.winner === side ? "victory" : "defeat"}`}>
            <div className="result-sigil">{ARMY_BY_ID[battle.players[battle.winner].armyId]!.emblem}</div>
            <p className="eyebrow">БОЙ ЗАВЕРШЁН · {battle.round} РАУНД</p>
            <h2>{battle.winner === side ? "Победа за вами" : "Знамя пало"}</h2>
            <p>{battle.winner === side ? "Поле осталось за вашей армией. Решающий приказ был отдан вовремя." : "Соперник выиграл эту дуэль. Составы равны — исход можно изменить тактикой."}</p>
            <div className="result-survivors">
              {battle.stacks.filter((stack) => stack.side === battle.winner && stack.count > 0).map((stack) => <span key={stack.id}><UnitMedallion stack={stack} compact /><b>{stack.count}</b></span>)}
            </div>
            <button className="button button--primary" onClick={onExit}><Swords size={19} /> Выбрать новую армию</button>
          </div>
        </div>
      )}
    </main>
  );
}
