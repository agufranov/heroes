import { useEffect, useRef } from "react";
import { Battle } from "./components/Battle";
import { Lobby } from "./components/Lobby";
import { useGameSession } from "./hooks/useGameSession";

export default function App() {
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
