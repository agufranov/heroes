import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Swords, Volume2 } from "lucide-react";
import { prepareMenuTheme, startPreparedMenuTheme } from "./audio/gameAudio";
import { Battle } from "./components/Battle";
import { Lobby } from "./components/Lobby";
import { useGameSession } from "./hooks/useGameSession";

type AudioGateState = "loading" | "ready" | "starting" | "error";

function AudioGate({ onStarted }: { onStarted: () => void }) {
  const [state, setState] = useState<AudioGateState>("loading");

  const prepare = () => {
    setState("loading");
    void prepareMenuTheme().then(() => setState("ready")).catch(() => setState("error"));
  };

  useEffect(prepare, []);

  const start = () => {
    setState("starting");
    void startPreparedMenuTheme().then(onStarted).catch(() => setState("error"));
  };

  return (
    <main className="audio-gate">
      <div className="audio-gate__card">
        <span className="audio-gate__sigil"><Swords size={34} /></span>
        <p>IRONBOUND · TACTICAL DUELS</p>
        <h1>Знамёна ждут</h1>
        {state === "loading" && (
          <div className="audio-gate__status" role="status">
            <LoaderCircle className="audio-gate__spinner" size={24} />
            <span>Готовим музыку…</span>
          </div>
        )}
        {state === "ready" && (
          <button className="button button--primary audio-gate__start" onClick={start}>
            <Volume2 size={22} />
            Войти с музыкой
          </button>
        )}
        {state === "starting" && (
          <div className="audio-gate__status" role="status">
            <LoaderCircle className="audio-gate__spinner" size={24} />
            <span>Начинаем…</span>
          </div>
        )}
        {state === "error" && (
          <div className="audio-gate__error" role="alert">
            <span>Музыка не загрузилась.</span>
            <button className="button button--primary" onClick={prepare}>Повторить</button>
            <button className="text-button" onClick={onStarted}>Продолжить без музыки</button>
          </div>
        )}
        <small>Игра откроется только когда тема будет готова к немедленному запуску.</small>
      </div>
    </main>
  );
}

function GameApp() {
  const game = useGameSession();
  const demoStarted = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!demoStarted.current && params.get("demo") === "battle") {
      demoStarted.current = true;
      game.startPractice(params.get("army") || "dawn-vanguard", "Странник");
    }
  }, [game.startPractice]);

  useEffect(() => {
    if (!game.notice) return;
    const timer = window.setTimeout(game.clearNotice, 3600);
    return () => window.clearTimeout(timer);
  }, [game.notice, game.clearNotice]);

  return (
    <>
      {game.battle ? (
        <Battle
          battle={game.battle}
          side={game.side}
          mode={game.mode}
          connection={game.connection}
          pending={game.pending}
          opponentConnected={game.opponentConnected}
          lastEvents={game.lastEvents}
          onCommand={game.dispatch}
          onExit={game.leaveBattle}
        />
      ) : (
        <Lobby
          connection={game.connection}
          waiting={game.waiting}
          onPractice={game.startPractice}
          onOnline={game.startOnline}
          onCancelQueue={game.cancelQueue}
        />
      )}
      {game.notice && <div className="toast" role="status"><span />{game.notice}<button onClick={game.clearNotice}>×</button></div>}
    </>
  );
}

export default function App() {
  const [audioStarted, setAudioStarted] = useState(false);
  return audioStarted ? <GameApp /> : <AudioGate onStarted={() => setAudioStarted(true)} />;
}
