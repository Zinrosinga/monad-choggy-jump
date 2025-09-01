"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import "../styles/ChoggyJump.css"; // <-- fix CSS import path
import Pipe from "./Pipe"; // your SVG pipe component
import Leaderboard from "./Leaderboard"; // import Leaderboard component
import { useAppConfig } from "./AppConfigProvider"; // optional (kept for parity)

/** ====== Game Configuration (logic coordinates) ====== */
const BASE_W = 800; // logic width
const BASE_H = 400; // logic height
const G = 1200; // gravity (px/s^2)
const JUMP_V = -320; // jump velocity (px/s)
const PIPE_W = 50; // pipe width
const PIPE_GAP = 150; // vertical gap between pipes
const PIPE_SPEED = 110; // pipe speed to left (px/s)
const PIPE_SPAWN_MS = 1800; // spawn interval (ms)
const GROUND = 0; // ground thickness if needed
const BIRD_X = 90; // bird's fixed x (logic)

/** Visual bird size (hitbox slightly smaller for fairness) */
// Bird visual size (hitbox slightly smaller for fairness)
const BIRD_W = 50; // Updated to match CSS
const BIRD_H = 50; // Updated to match CSS
const HIT_W = 22;
const HIT_H = 18;

/** Pipe object used in game loop (rename to avoid name clash with Pipe component) */
type GamePipe = {
  id: number;
  x: number; // left (logic)
  gapY: number; // center y of the gap (logic)
  passed: boolean; // for scoring
};

type State = "READY" | "PLAYING" | "PAUSED" | "OVER";

interface GameProps {
  playerAddress?: string;
  onScoreChange?: (score: number) => void;
  monadUser?: { username: string } | null;
}

export default function ChoggyJump({
  playerAddress,
  onScoreChange,
  monadUser,
}: GameProps) {
  // Optional env (kept for consistency with other components of your app)
  const env = useAppConfig();

  /** ---------- Responsive scale (display only) ---------- */
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      // Fit both width & height, keep aspect ratio BASE_W:BASE_H
      setScale(Math.min(cw / BASE_W, ch / BASE_H));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  // ------- Game state -------
  const [state, setState] = useState<State>("READY");
  const [score, setScore] = useState(0);
  const [clickCount, setClickCount] = useState(0); // Track clicks for scoring
  const [best, setBest] = useState<number>(() => {
    const v = localStorage.getItem("flappy_best_simple");
    return v ? parseInt(v, 10) : 0;
  });
  const [timeSec, setTimeSec] = useState(0); // elapsed seconds

  /** ---------- Bird physics ---------- */
  const [birdY, setBirdY] = useState(BASE_H / 2);
  const vRef = useRef(0); // vertical velocity (px/s)

  /** ---------- Pipes ---------- */
  const [pipes, setPipes] = useState<GamePipe[]>([]);
  const nextIdRef = useRef(1);

  /** ---------- Timing ---------- */
  const lastTsRef = useRef<number | null>(null);
  const spawnAccumRef = useRef(0);

  /** ---------- Input handlers ---------- */
  const jump = useCallback(() => {
    if (state === "READY") {
      // start game on first input
      setState("PLAYING");
      setScore(0);
      setClickCount(0); // Reset click count
      setTimeSec(0);
      setPipes([]);
      vRef.current = JUMP_V;
      setBirdY(BASE_H / 2);
      lastTsRef.current = null;
      spawnAccumRef.current = 0;
      return;
    }
    if (state === "PLAYING") {
      vRef.current = JUMP_V;
      // Add 1 point per click
      setClickCount(prev => prev + 1);
      setScore(prev => prev + 1);
    }
    if (state === "OVER") {
      // quick restart
      setState("READY");
      setScore(0);
      setClickCount(0); // Reset click count
      setTimeSec(0);
      setPipes([]);
      vRef.current = 0;
      setBirdY(BASE_H / 2);
      lastTsRef.current = null;
      spawnAccumRef.current = 0;
    }
  }, [state]);

  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        jump();
      } else if (e.code === "KeyP") {
        if (state === "PLAYING") setState("PAUSED");
        else if (state === "PAUSED") setState("PLAYING");
      } else if (e.code === "KeyR") {
        setState("READY");
        setScore(0);
        setTimeSec(0);
        setPipes([]);
        vRef.current = 0;
        setBirdY(BASE_H / 2);
        lastTsRef.current = null;
        spawnAccumRef.current = 0;
      }
    },
    [jump, state]
  );

  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onKey]);

  const onPointer = () => jump();

  /** ---------- Timer (UI only) ---------- */
  useEffect(() => {
    const timer = setInterval(() => {
      if (state === "PLAYING") setTimeSec((t) => t + 0.5);
    }, 500);
    return () => clearInterval(timer);
  }, [state]);

  /** ---------- Core game loop ---------- */
  useEffect(() => {
    let raf = 0;

    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (state !== "PLAYING") {
        lastTsRef.current = ts; // keep ts fresh to avoid delta burst
        return;
      }

      const last = lastTsRef.current ?? ts;
      const dt = Math.min(0.033, (ts - last) / 1000); // clamp to ~33ms
      lastTsRef.current = ts;

      // Bird physics
      vRef.current += G * dt;
      let newY = birdY + vRef.current * dt;

      // World bounds
      if (newY < 0) newY = 0;
      if (newY + BIRD_H > BASE_H - GROUND) {
        newY = BASE_H - GROUND - BIRD_H;
        gameOver();
      }
      setBirdY(newY);

      // Move pipes
      setPipes((prev) => {
        const moved = prev.map((p) => ({ ...p, x: p.x - PIPE_SPEED * dt }));
        const filtered = moved.filter((p) => p.x + PIPE_W > 0);

        // Score when pipe's right edge passes the bird X once
        let gained = 0;
        filtered.forEach((p) => {
          if (!p.passed && p.x + PIPE_W < BIRD_X) {
            p.passed = true;
            gained += 10; // 10 points per pipe passed
          }
        });
        if (gained) {
          setScore((s) => {
            const ns = s + gained;
            onScoreChange?.(ns);
            return ns;
          });
        }
        return filtered;
      });

      // Spawn pipes
      spawnAccumRef.current += dt * 1000;
      if (spawnAccumRef.current >= PIPE_SPAWN_MS) {
        spawnAccumRef.current = 0;
        const gapY = randInt(70, BASE_H - 70); // margins top/bottom
        setPipes((prev) => [
          ...prev,
          { id: nextIdRef.current++, x: BASE_W, gapY, passed: false },
        ]);
      }

      // Collision vs pipes
      const hit = collideWithPipes(BIRD_X, newY, pipes);
      if (hit) gameOver();
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, birdY, pipes]);

  const gameOver = () => {
    setState("OVER");
    setBest((b) => {
      const next = Math.max(b, score);
      localStorage.setItem("flappy_best_simple", String(next));
      return next;
    });
    onScoreChange?.(score);
  };

  /** AABB collision using slightly smaller hitbox */
  function collideWithPipes(bx: number, by: number, list: GamePipe[]) {
    const bx1 = bx + (BIRD_W - HIT_W) / 2;
    const by1 = by + (BIRD_H - HIT_H) / 2;
    const bx2 = bx1 + HIT_W;
    const by2 = by1 + HIT_H;

    for (const p of list) {
      const topRect = {
        x1: p.x,
        y1: 0,
        x2: p.x + PIPE_W,
        y2: p.gapY - PIPE_GAP / 2,
      };
      const botRect = {
        x1: p.x,
        y1: p.gapY + PIPE_GAP / 2,
        x2: p.x + PIPE_W,
        y2: BASE_H,
      };
      if (
        rectOverlap(bx1, by1, bx2, by2, topRect) ||
        rectOverlap(bx1, by1, bx2, by2, botRect)
      ) {
        return true;
      }
    }
    return false;
  }

  function rectOverlap(
    bx1: number,
    by1: number,
    bx2: number,
    by2: number,
    r: { x1: number; y1: number; x2: number; y2: number }
  ) {
    return !(bx2 < r.x1 || bx1 > r.x2 || by2 < r.y1 || by1 > r.y2);
  }

  const togglePause = () => {
    if (state === "PLAYING") setState("PAUSED");
    else if (state === "PAUSED") setState("PLAYING");
  };

  const restart = () => {
    setState("READY");
    setScore(0);
    setClickCount(0); // Reset click count
    setTimeSec(0);
    setPipes([]);
    vRef.current = 0;
    setBirdY(BASE_H / 2);
    lastTsRef.current = null;
    spawnAccumRef.current = 0;
  };

  const [lastSavedScore, setLastSavedScore] = useState(0); // prevent duplicate save
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false); // manage leaderboard visibility

  const saveScore = async () => {
    if (!playerAddress) {
      alert("Please login to save your score!");
      return;
    }
    if (score === 0) {
      alert("Please play and earn some points before saving!");
      return;
    }
    if (score <= lastSavedScore) {
      alert("This score has already been saved! Try to get a higher score.");
      return;
    }

    try {
      const response = await fetch('/api/save-score', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          playerAddress,
          scoreAmount: score,
          game: 'choggy-jump',
        }),
      });

      const result = await response.json();

      if (result.success) {
        alert(`✅ Score saved successfully!\nScore: ${score}\nTransaction: ${result.transactionHash?.slice(0, 6)}...${result.transactionHash?.slice(-4) || ''}`);
        setLastSavedScore(score);
        // Update best score if needed
        if (score > best) {
          setBest(score);
          localStorage.setItem("flappy_best_simple", String(score));
        }
      } else {
        throw new Error(result.error || "Failed to save score");
      }
    } catch (error) {
      console.error("❌ Failed to save score:", error);
      alert(`Failed to save score: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  };

  const timeStr = `${Math.floor(timeSec).toString().padStart(2, "0")}s`;

  return (
    <div className="fb-wrap">
      {/* HUD */}
      <div className="hud">
        <div className="chip">Score: {score}</div>
        <div className="chip">Best: {best}</div>
        <div className="chip">Time: {timeStr}</div>
        <div className="spacer" />
        <button className="btn ghost" onClick={restart}>
          Restart
        </button>
        <button 
          className="btn" 
          onClick={saveScore}
          disabled={!playerAddress || score === 0 || score <= lastSavedScore}
        >
          Save Score
        </button>
        <button className="btn ghost" onClick={() => setIsLeaderboardOpen(true)}>
          Leaderboard
        </button>
      </div>

      {/* Responsive container that controls scale */}
      <div
        ref={containerRef}
        className="board-outer"
        style={
          {
            // pass logic size & current scale into CSS variables
            "--base-w": `${BASE_W}px`,
            "--base-h": `${BASE_H}px`,
            "--scale": scale,
          } as React.CSSProperties
        }
      >
        <div
          className={`board ${state.toLowerCase()}`}
          onMouseDown={onPointer}
          onTouchStart={onPointer}
        >
          {/* Bird (replace with sprite when ready) */}
          <div
            className="bird"
            style={{ left: BIRD_X, top: birdY, width: BIRD_W, height: BIRD_H }}
          />

          {/* Pipes */}
          {pipes.map((p) => {
            const topH = Math.max(0, p.gapY - PIPE_GAP / 2);
            const botY = p.gapY + PIPE_GAP / 2;
            const botH = Math.max(0, BASE_H - botY);
            return (
              <React.Fragment key={p.id}>
                <Pipe
                  x={p.x}
                  y={0}
                  width={PIPE_W}
                  height={topH}
                  className="pipe"
                />
                <Pipe
                  x={p.x}
                  y={botY}
                  width={PIPE_W}
                  height={botH}
                  flip
                  className="pipe"
                />
              </React.Fragment>
            );
          })}

          {/* Overlays */}
          {state === "READY" && (
            <div className="overlay">
              <div className="title">CHOGGY JUMP</div>
              <div className="subtitle">Click / Tap / Space to start</div>
            </div>
          )}
          {state === "PAUSED" && (
            <div className="overlay">
              <div className="title">PAUSED</div>
              <div className="subtitle">Press P / click Pause to resume</div>
            </div>
          )}
          {state === "OVER" && (
            <div className="overlay">
              <div className="title">GAME OVER</div>
              <div className="subtitle">
                Score {score} · Best {best} · Press Space / Restart
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="hint">
        Controls: Space / Click to jump · P to pause · R to restart
      </div>

      {/* Leaderboard Modal */}
      {isLeaderboardOpen && (
        <div className="leaderboard-overlay">
          <div className="leaderboard-container">
            <div className="popup-header">
              <h2 className="popup-title">Leaderboard</h2>
              <button 
                className="close-btn" 
                onClick={() => setIsLeaderboardOpen(false)}
              >
                ✕
              </button>
            </div>
            <div className="popup-body">
              <Leaderboard
                playerAddress={playerAddress}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Helpers */
function randInt(a: number, b: number) {
  return Math.floor(Math.random() * (b - a + 1)) + a;
}
