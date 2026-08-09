import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, Swords } from "lucide-react";
import { prepareMenuTheme, startPreparedMenuTheme } from "./audio/gameAudio";
import { Battle } from "./components/Battle";
import { Lobby } from "./components/Lobby";
import { useGameSession } from "./hooks/useGameSession";

function AudioGate({ onStarted }: { onStarted: () => void }) {
  const [state, setState] = useState<"loading" | "starting" | "needs-gesture" | "error">("loading");

  const startFromGesture = useCallback(() => {
    if (state !== "needs-gesture") return;
    setState("starting");
    void startPreparedMenuTheme()
      .then(onStarted)
      .catch(() => setState("error"));
  }, [onStarted, state]);

  useEffect(() => {
    let active = true;

    const startGame = async () => {
      try {
        await prepareMenuTheme();
        if (!active) return;
        setState("starting");
        await startPreparedMenuTheme();
        if (active) onStarted();
      } catch {
        if (active) setState("needs-gesture");
      }
    };

    void startGame();
    return () => { active = false; };
  }, [onStarted]);

  return (
    <main
      className={`audio-gate ${state === "needs-gesture" ? "is-interactive" : ""}`}
      tabIndex={state === "needs-gesture" ? 0 : -1}
      onPointerDown={startFromGesture}
      onKeyDown={(event) => {
        if (event.code === "Enter" || event.code === "Space") startFromGesture();
      }}
    >
      <div className="audio-gate__card">
        <span className="audio-gate__sigil"><Swords size={34} /></span>
        <p>IRONBOUND · TACTICAL DUELS</p>
        <h1>Знамёна ждут</h1>
        <div className="audio-gate__status" role="status">
          {state === "needs-gesture" ? (
            <span>Нажмите, чтобы продолжить</span>
          ) : state === "error" ? (
            <span>Не удалось запустить игру. Обновите страницу.</span>
          ) : (
            <><LoaderCircle className="audio-gate__spinner" size={24} /><span>Подготавливаем игру…</span></>
          )}
        </div>
        <small>Собираем армии и поднимаем знамёна.</small>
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
  const enterGame = useRef(() => setAudioStarted(true)).current;
  return audioStarted ? <GameApp /> : <AudioGate onStarted={enterGame} />;
}
