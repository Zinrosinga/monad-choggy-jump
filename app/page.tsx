"use client";
import { useState, useCallback } from "react";

// Game is the main part: load immediately
import ChoggyJump from "./components/ChoggyJump";
// Auth is small, load immediately
import WalletConnect from "./components/WalletConnect";



export default function Home() {
  const [playerAddress, setPlayerAddress] = useState<string | null>(null);

  const [monadUser, setMonadUser] = useState<{ username: string } | null>(null);

  // Stable callbacks for child components
  const handleAddressChange = useCallback((addr: string | null) => {
    setPlayerAddress(addr ?? null);
  }, []);

  const handleScoreChange = useCallback((score: number) => {
    // Handle score change from game
    console.log('Game score changed:', score);
  }, []);

  const handleMonadUserChange = useCallback((user: { username: string } | null) => {
    setMonadUser(user);
  }, []);

  return (
    <div className="app-container">
      {/* Header with Logo and Auth */}
      <section className="auth-section">
        <div className="logo-section">
          <img src="/choggy-jum-logo.png" alt="Monad Games" className="logo" />
          <span className="logo-text">Monad Game</span>
        </div>
        <WalletConnect
          onAddressChange={handleAddressChange}
          onMonadUserChange={handleMonadUserChange}
        />
      </section>

      {/* Game */}
      <section className="game-section">
        <ChoggyJump
          playerAddress={playerAddress ?? undefined}
          onScoreChange={handleScoreChange}
          monadUser={monadUser}
        />
      </section>

      {/* Footer */}

    </div>
  );
}
