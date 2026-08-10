import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Swords } from "lucide-react";
import { prepareMenuTheme, prepareWindowsError, startPreparedMenuTheme, unlockPreparedWindowsError } from "./audio/gameAudio";
import { Battle } from "./components/Battle";
import { Lobby } from "./components/Lobby";
import { useGameSession } from "./hooks/useGameSession";

function AudioGate({ onStarted }: { onStarted: () => void }) {
  const [state, setState] = useState<"loading" | "ready" | "starting" | "error">("loading");

  const prepare = () => {
    setState("loading");
    void Promise.all([prepareMenuTheme(), prepareWindowsError()])
      .then(() => setState("ready"))
      .catch(() => setState("error"));
  };

  const start = () => {
    setState("starting");
    const effectsUnlocked = unlockPreparedWindowsError();
    const musicStarted = startPreparedMenuTheme();
    void Promise.all([effectsUnlocked, musicStarted])
      .then(onStarted)
      .catch(() => setState("error"));
  };

  useEffect(() => {
    prepare();
  }, []);

  return (
    <main className="audio-gate">
      <div className="audio-gate__card">
        <span className="audio-gate__sigil"><Swords size={34} /></span>
        <p>IRONBOUND · TACTICAL DUELS</p>
        <h1>Знамёна ждут</h1>
        {state === "ready" ? (
          <button className="button button--primary audio-gate__start" onClick={start}>Войти</button>
        ) : state === "error" ? (
          <div className="audio-gate__error" role="alert">
            <span>Не удалось подготовить игру.</span>
            <button className="button button--primary" onClick={prepare}>Повторить</button>
          </div>
        ) : (
          <div className="audio-gate__status" role="status">
            <LoaderCircle className="audio-gate__spinner" size={24} />
            <span>{state === "starting" ? "Открываем игру…" : "Подготавливаем игру…"}</span>
          </div>
        )}
        <small>Собираем армии и поднимаем знамёна.</small>
      </div>
    </main>
  );
}

function GameApp() {
  const game = useGameSession();
  const demoStarted = useRef(false);
  const [cdInserted, setCdInserted] = useState(false);
  const [cdErrorOpen, setCdErrorOpen] = useState(false);
  const [cdPromptShown, setCdPromptShown] = useState(false);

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
          chatMessages={game.chatMessages}
          onCommand={game.dispatch}
          onSendChat={game.sendChat}
          onExit={game.leaveBattle}
        />
      ) : (
        <Lobby
          connection={game.connection}
          waiting={game.waiting}
          cdInserted={cdInserted}
          cdErrorOpen={cdErrorOpen}
          cdPromptShown={cdPromptShown}
          onCdInsertedChange={setCdInserted}
          onCdErrorOpenChange={setCdErrorOpen}
          onCdPromptShown={setCdPromptShown}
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
