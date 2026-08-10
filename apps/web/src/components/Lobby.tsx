import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { ARMIES, CREATURES, FACTION_NAMES, armyPower, type ArmyPreset } from "@ironbound/game";
import { ChevronRight, CircleHelp, Disc, Gamepad2, Scale, Search, ShieldCheck, Sparkles, Swords, Users, Volume2, VolumeX, Wifi, WifiOff, X } from "lucide-react";
import { playMenuTheme, playWindowsError, stopMusic, useAudioMuted } from "../audio/gameAudio";
import type { ConnectionState } from "../hooks/useGameSession";
import { UnitSprite } from "./UnitSprite";
import { WindowsErrorDialog } from "./WindowsErrorDialog";

interface LobbyProps {
  connection: ConnectionState;
  waiting: boolean;
  cdInserted: boolean;
  cdErrorOpen: boolean;
  cdPromptShown: boolean;
  onCdInsertedChange: (inserted: boolean) => void;
  onCdErrorOpenChange: (open: boolean) => void;
  onCdPromptShown: (shown: boolean) => void;
  onPractice: (armyId: string, playerName: string) => void;
  onOnline: (armyId: string, playerName: string) => void;
  onCancelQueue: () => void;
}

function ArmyCard({ army, selected, onSelect }: { army: ArmyPreset; selected: boolean; onSelect: () => void }) {
  const power = armyPower(army);
  return (
    <button
      className={`army-card ${selected ? "is-selected" : ""}`}
      style={{ "--faction": army.color, "--accent": army.accent } as CSSProperties}
      onClick={onSelect}
      aria-pressed={selected}
    >
      <span className="army-card__glow" />
      <span className="army-emblem" aria-hidden="true">{army.emblem}</span>
      <span className="army-card__body">
        <small>{FACTION_NAMES[army.faction]}</small>
        <strong>{army.name}</strong>
        <span>{army.epithet}</span>
      </span>
      <span className="army-card__power"><Scale size={13} /> {power.toLocaleString("ru-RU")}</span>
      <ChevronRight className="army-card__arrow" size={18} />
    </button>
  );
}

function RosterRow({ army, index }: { army: ArmyPreset; index: number }) {
  const stack = army.stacks[index]!;
  const unit = CREATURES[stack.creatureId]!;
  return (
    <div className="roster-row">
      <div className="unit-portrait" style={{ "--tier": unit.tier } as CSSProperties}>
        <UnitSprite creatureId={stack.creatureId} variant="roster" />
        <b>{stack.count}</b>
      </div>
      <div className="roster-row__copy">
        <strong>{unit.name}</strong>
        <span>{unit.ability}</span>
      </div>
      <div className="roster-row__stats">
        <span title="Атака">⚔ {unit.attack}</span>
        <span title="Защита">◆ {unit.defense}</span>
        <span title="Урон">{unit.minDamage}–{unit.maxDamage}</span>
      </div>
    </div>
  );
}

export function Lobby({ connection, waiting, cdInserted, cdErrorOpen, cdPromptShown, onCdInsertedChange, onCdErrorOpenChange, onCdPromptShown, onPractice, onOnline, onCancelQueue }: LobbyProps) {
  const [audioMuted, toggleAudio] = useAudioMuted();
  const [selectedId, setSelectedId] = useState(ARMIES[0]!.id);
  const [playerName, setPlayerName] = useState(() => localStorage.getItem("ironbound.player-name") || "Странник");
  const [pendingStart, setPendingStart] = useState<"practice" | "online" | null>(null);
  const selected = ARMIES.find((army) => army.id === selectedId)!;
  const power = armyPower(selected);
  const averagePower = useMemo(() => ARMIES.reduce((sum, army) => sum + armyPower(army), 0) / ARMIES.length, []);
  const balanceDelta = Math.round((power / averagePower - 1) * 1000) / 10;

  useEffect(() => {
    playMenuTheme();
    return stopMusic;
  }, []);

  useEffect(() => {
    if (cdErrorOpen) playWindowsError();
  }, [cdErrorOpen]);

  const saveName = () => {
    const cleanName = playerName.trim().slice(0, 24) || "Странник";
    localStorage.setItem("ironbound.player-name", cleanName);
    return cleanName;
  };

  const showCdError = (intent: "practice" | "online") => {
    setPendingStart(intent);
    onCdPromptShown(true);
    onCdErrorOpenChange(true);
  };

  const startPractice = () => {
    if (!cdPromptShown || !cdInserted) { showCdError("practice"); return; }
    onPractice(selected.id, saveName());
  };

  const startOnline = () => {
    if (!cdPromptShown || !cdInserted) { showCdError("online"); return; }
    onOnline(selected.id, saveName());
  };

  const insertCdAndContinue = () => {
    const intent = pendingStart;
    onCdInsertedChange(true);
    onCdErrorOpenChange(false);
    setPendingStart(null);
    if (intent === "practice") onPractice(selected.id, saveName());
    else if (intent === "online" && connection === "online") onOnline(selected.id, saveName());
  };

  const cancelCdPrompt = () => {
    setPendingStart(null);
    onCdErrorOpenChange(false);
  };

  return (
    <main className="lobby-shell">
      <div className="lobby-noise" />
      <header className="lobby-header">
        <a className="brand" href="#top" aria-label="Ironbound — на главную">
          <span className="brand__mark"><Swords size={22} /></span>
          <span><strong>IRONBOUND</strong><small>TACTICAL DUELS</small></span>
        </a>
        <div className="lobby-header__meta">
          <span className="build-chip">PLAYTEST · 0.1</span>
          <button
            className={`cd-toggle ${cdInserted ? "is-inserted" : ""}`}
            onClick={() => onCdInsertedChange(!cdInserted)}
            aria-pressed={cdInserted}
            aria-label={cdInserted ? "Извлечь оригинальный CD Heroes III" : "Вставить оригинальный CD Heroes III"}
          >
            <Disc size={16} />
            <span>CD</span>
            <i aria-hidden="true"><b /></i>
            <strong>{cdInserted ? "ВСТАВЛЕН" : "ИЗВЛЕЧЁН"}</strong>
          </button>
          <span className={`connection-chip ${connection}`}>
            {connection === "online" ? <Wifi size={14} /> : <WifiOff size={14} />}
            {connection === "online" ? "Сервер доступен" : connection === "connecting" ? "Подключение…" : "Сервер не отвечает"}
          </span>
          <button className="icon-button" onClick={toggleAudio} aria-pressed={audioMuted} aria-label={audioMuted ? "Включить музыку" : "Выключить музыку"} title={audioMuted ? "Включить музыку" : "Выключить музыку"}>
            {audioMuted ? <VolumeX size={19} /> : <Volume2 size={19} />}
          </button>
          <button className="icon-button" aria-label="О проекте" title="О проекте"><CircleHelp size={19} /></button>
        </div>
      </header>

      <section className="lobby-intro" id="top">
        <div>
          <p className="eyebrow"><span /> СЕТЕВАЯ ПОШАГОВАЯ ТАКТИКА</p>
          <h1>Выберите знамя.<br /><em>Испытайте тактика.</em></h1>
        </div>
        <p>Шесть выверенных армий. Никакой прокачки и случайных усилений — только позиция, темп и правильное заклинание.</p>
      </section>

      <section className="lobby-stage">
        <div className="army-browser">
          <div className="section-heading">
            <div><small>01</small><div><span>ПРЕДОПРЕДЕЛЁННЫЕ АРМИИ</span><strong>Выбор состава</strong></div></div>
            <span className="count-chip"><ShieldCheck size={14} /> {ARMIES.length} сбалансированных знамён</span>
          </div>
          <div className="army-grid">
            {ARMIES.map((army) => <ArmyCard key={army.id} army={army} selected={selectedId === army.id} onSelect={() => setSelectedId(army.id)} />)}
          </div>
          <div className="balance-note">
            <Scale size={18} />
            <div><strong>Коридор баланса: ±1%</strong><span>Стоимость учитывает характеристики, дальнюю атаку, полёт и особые умения.</span></div>
            <span className="balance-note__value">{balanceDelta > 0 ? "+" : ""}{balanceDelta}%</span>
          </div>
        </div>

        <aside className="army-inspector" style={{ "--faction": selected.color, "--accent": selected.accent } as CSSProperties}>
          <div className="inspector-banner">
            <span className="inspector-banner__rays" />
            <span className="inspector-emblem">{selected.emblem}</span>
            <div><small>{FACTION_NAMES[selected.faction]}</small><h2>{selected.name}</h2><span>{selected.epithet}</span></div>
          </div>
          <p className="inspector-description">{selected.description}</p>

          <div className="hero-line">
            <div className="hero-avatar"><span>{selected.emblem}</span></div>
            <div><small>КОМАНДУЮЩИЙ</small><strong>{selected.hero.name}</strong><span>{selected.hero.title}</span></div>
            <div className="mana-orb"><Sparkles size={13} /><b>{selected.hero.mana}</b><span>мана</span></div>
          </div>

          <div className="roster-heading"><span>БОЕВОЙ СОСТАВ</span><small>4 отряда · {selected.stacks.reduce((sum, stack) => sum + stack.count, 0)} существ</small></div>
          <div className="roster-list">
            {selected.stacks.map((_, index) => <RosterRow key={index} army={selected} index={index} />)}
          </div>

          <div className="spell-ribbon">
            <span>КНИГА</span>
            {selected.hero.spells.map((spellId) => <span key={spellId} className="spell-mini" title={spellId}>{spellId === "fire-lance" ? "✦" : spellId === "haste" ? "➳" : spellId === "stone-skin" ? "⬢" : spellId === "renewal" ? "❈" : "❄"}</span>)}
            <small>1 заклинание / раунд</small>
          </div>
        </aside>
      </section>

      <section className="match-dock">
        <label className="name-field">
          <span>ИМЯ В БОЮ</span>
          <input value={playerName} maxLength={24} onChange={(event) => setPlayerName(event.target.value)} onBlur={saveName} />
        </label>
        <div className="selected-summary">
          <span className="selected-summary__emblem" style={{ background: selected.color }}>{selected.emblem}</span>
          <div><small>ВЫ БЕРЁТЕ</small><strong>{selected.name}</strong></div>
          <span className="power-total"><Scale size={15} /><b>{power.toLocaleString("ru-RU")}</b> силы</span>
        </div>
        <div className="match-actions">
          <button className="button button--secondary" onClick={startPractice}>
            <Gamepad2 size={19} /><span><small>ПРОВЕРИТЬ СОСТАВ</small>Бой с тактиком</span>
          </button>
          <button className="button button--primary" disabled={cdInserted && connection !== "online"} onClick={startOnline}>
            <Search size={20} /><span><small>БЫСТРЫЙ ПОИСК</small>Найти соперника</span><ChevronRight size={20} />
          </button>
        </div>
      </section>

      <footer className="lobby-footer">
        <span><Users size={14} /> Без регистрации · анонимная сессия</span>
        <span>Правила и контент: {new Date().getFullYear()}</span>
        <span>Сервер утверждает каждый ход</span>
      </footer>

      {waiting && (
        <div className="queue-overlay" role="dialog" aria-modal="true" aria-label="Поиск соперника">
          <div className="queue-card" style={{ "--faction": selected.color, "--accent": selected.accent } as CSSProperties}>
            <button className="queue-card__close" onClick={onCancelQueue} aria-label="Отменить поиск"><X size={18} /></button>
            <div className="search-sigil"><span>{selected.emblem}</span><i /><i /><i /></div>
            <p className="eyebrow">ПОИСК ДОСТОЙНОГО СОПЕРНИКА</p>
            <h2>Знамя поднято</h2>
            <p>Откройте игру во второй вкладке или на другом устройстве, чтобы сразу проверить сетевую дуэль.</p>
            <div className="queue-army"><span>{selected.emblem}</span><div><small>ВАШ СОСТАВ</small><strong>{selected.name}</strong></div><b>{power.toLocaleString("ru-RU")}</b></div>
            <button className="text-button" onClick={onCancelQueue}>Отменить поиск</button>
          </div>
        </div>
      )}
      <WindowsErrorDialog
        open={cdErrorOpen}
        onInsert={insertCdAndContinue}
        onCancel={cancelCdPrompt}
      />
    </main>
  );
}
