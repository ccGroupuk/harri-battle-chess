import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { PieceIcon } from "@/components/PieceIcon";
import { useMyDrawings, imagesForSide, type DrawnImages } from "@/hooks/use-drawings";
import { useAuth } from "@/hooks/use-auth";
import { useClaimXp, newBattleId } from "@/hooks/use-xp";
import { celebrateWin, mournLoss } from "@/lib/celebrate";
import { ArrowLeft, RotateCcw, Undo2, Crown, Skull, Flag } from "lucide-react";
import {
  type TPState,
  type TPColor,
  type TPMove,
  type TPPiece,
  TEAM_NAMES,
  TP_CHARACTER_NAMES,
  initialState,
  legalMovesFrom,
  makeMove,
  chooseAIMove,
  cellPolygon,
  cellCentre,
  isLightCell,
  inCheck,
  findKing,
  giveUp,
} from "@/lib/three-player-engine";

const SIZE = 600;
const HUMAN: TPColor = 0;
const AI_DELAY_MS = 650;

const TEAM_STYLE: Record<TPColor, { text: string; border: string; bg: string; dot: string }> = {
  0: { text: "text-blue-300", border: "border-blue-400/60", bg: "bg-blue-500/10", dot: "bg-blue-400" },
  1: { text: "text-yellow-300", border: "border-yellow-400/60", bg: "bg-yellow-500/10", dot: "bg-yellow-400" },
  2: { text: "text-red-300", border: "border-red-500/60", bg: "bg-red-500/10", dot: "bg-red-500" },
};

const LETTERS: Record<string, string> = { king: "K", queen: "Q", rook: "R", bishop: "B", knight: "N", pawn: "P" };

function XMenPiece({ piece }: { piece: TPPiece }) {
  return (
    <div
      className="w-full h-full rounded-md border border-yellow-400/70 bg-gradient-to-br from-blue-900 to-zinc-950 flex items-center justify-center relative overflow-hidden"
      style={{ filter: "drop-shadow(0 0 4px rgba(250,204,21,0.6))" }}
      title={TP_CHARACTER_NAMES[piece.type][1]}
      data-testid={`tp-piece-xmen-${piece.type}`}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full opacity-80">
        <circle cx="50" cy="50" r="34" fill="none" stroke="#facc15" strokeWidth="6" />
        <path d="M30,28 L70,72 M70,28 L30,72" stroke="#facc15" strokeWidth="12" strokeLinecap="round" />
      </svg>
      <span className="relative z-10 text-[10px] sm:text-xs font-black text-white drop-shadow">{LETTERS[piece.type]}</span>
    </div>
  );
}

function BoardPiece({ piece, heroImages, villainImages }: { piece: TPPiece; heroImages?: DrawnImages; villainImages?: DrawnImages }) {
  if (piece.color === 1) return <XMenPiece piece={piece} />;
  const images = piece.color === 0 ? heroImages : villainImages;
  return (
    <PieceIcon
      piece={{ type: piece.type, color: piece.color === 0 ? "w" : "b" } as any}
      className="w-full h-full"
      pieceStyle={images ? { drawnImages: images } : undefined}
    />
  );
}

export default function ThreePlayerGame() {
  const [state, setState] = useState<TPState>(() => initialState());
  const [history, setHistory] = useState<TPState[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const { data: myDrawings } = useMyDrawings();
  const heroImages = imagesForSide(myDrawings, "w");
  const villainImages = imagesForSide(myDrawings, "b");

  const over = state.winner !== null || state.drawn;

  // XP: win 300, draw 150, knocked out 0. One reward per battle.
  const { user } = useAuth();
  const claimXp = useClaimXp();
  const battleId = useRef(newBattleId());
  const claimedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!user || claimedFor.current === battleId.current) return;
    const result = state.winner === HUMAN ? "win" : state.drawn && state.alive[HUMAN] ? "draw" : !state.alive[HUMAN] || over ? "loss" : null;
    if (!result) return;
    claimedFor.current = battleId.current;
    claimXp.mutate({ kind: "three-player", battleId: battleId.current, result });
  }, [state.winner, state.drawn, state.alive[HUMAN], over, user?.id]);
  const myTurn = state.turn === HUMAN && !over && state.alive[HUMAN];

  const targets = useMemo<TPMove[]>(
    () => (selected !== null && myTurn ? legalMovesFrom(state, selected) : []),
    [selected, state, myTurn],
  );

  // AI turns
  useEffect(() => {
    if (over || state.turn === HUMAN) return;
    const t = setTimeout(() => {
      setState((s) => {
        if (s.turn === HUMAN || s.winner !== null || s.drawn) return s;
        const m = chooseAIMove(s);
        return m ? makeMove(s, m) : s;
      });
    }, AI_DELAY_MS);
    return () => clearTimeout(t);
  }, [state, over]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [state.log.length]);

  const onCellClick = (i: number) => {
    if (!myTurn) return;
    const move = targets.find((m) => m.to === i);
    if (move) {
      setHistory((h) => [...h, state]);
      setState(makeMove(state, move));
      setSelected(null);
      return;
    }
    const p = state.board[i];
    setSelected(p && p.color === HUMAN && selected !== i ? i : null);
  };

  const undo = () => {
    if (!history.length) return;
    setState(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
    setSelected(null);
  };

  // Confetti + horn if you win the battle; "womp womp womp" when you're knocked out.
  const fxFor = useRef<string | null>(null);
  useEffect(() => {
    if (fxFor.current === battleId.current) return;
    if (state.winner === HUMAN) {
      fxFor.current = battleId.current;
      celebrateWin();
    } else if (!state.alive[HUMAN]) {
      fxFor.current = battleId.current;
      mournLoss();
    }
  }, [state.winner, state.alive[HUMAN]]);

  const restart = () => {
    battleId.current = newBattleId();
    setState(initialState());
    setHistory([]);
    setSelected(null);
  };

  const checkedKings = new Set<number>(
    ([0, 1, 2] as TPColor[]).filter((c) => state.alive[c] && inCheck(state, c)).map((c) => findKing(state.board, c)),
  );

  const status = state.drawn
    ? "Draw!"
    : state.winner !== null
      ? state.winner === HUMAN
        ? "VICTORY! The Heroes win!"
        : `${TEAM_NAMES[state.winner]} win!`
      : !state.alive[HUMAN]
        ? `You're out. ${TEAM_NAMES[state.turn]} are moving...`
        : myTurn
          ? inCheck(state, HUMAN)
            ? "Your move: you're in CHECK!"
            : "Your move"
          : `${TEAM_NAMES[state.turn]} are thinking...`;

  return (
    <div className="min-h-screen bg-background text-foreground p-2 sm:p-4" data-testid="page-three-player">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between gap-2 mb-3">
          <Link href="/">
            <Button variant="ghost" size="sm" data-testid="button-back-to-base">
              <ArrowLeft className="w-4 h-4 mr-1" /> Back to Base
            </Button>
          </Link>
          <h1 className="text-lg sm:text-2xl font-black tracking-wider text-center">
            <span className="text-blue-400">HEROES</span> <span className="text-muted-foreground">vs</span>{" "}
            <span className="text-yellow-300">X-MEN</span> <span className="text-muted-foreground">vs</span>{" "}
            <span className="text-red-400">VILLAINS</span>
          </h1>
          <div className="w-24" />
        </div>

        <div
          className={`text-center font-bold mb-2 text-sm sm:text-base ${over ? "text-yellow-300 text-lg sm:text-xl" : ""}`}
          data-testid="text-tp-status"
        >
          {status}
        </div>

        <div className="flex flex-col lg:flex-row gap-4 items-start">
          {/* Board */}
          <div className="relative w-full max-w-[640px] mx-auto aspect-square" data-testid="tp-board">
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 w-full h-full select-none">
              {state.board.map((_, i) => {
                const pts = cellPolygon(i, SIZE)
                  .map((p) => `${p.x},${p.y}`)
                  .join(" ");
                const isSel = selected === i;
                const isLast = state.lastMove && (state.lastMove.from === i || state.lastMove.to === i);
                const fill = isSel
                  ? "#2563eb"
                  : checkedKings.has(i)
                    ? "#b91c1c"
                    : isLast
                      ? isLightCell(i)
                        ? "#a3a35a"
                        : "#7a7a3a"
                      : isLightCell(i)
                        ? "#52525b"
                        : "#27272a";
                return (
                  <polygon
                    key={i}
                    points={pts}
                    fill={fill}
                    stroke="#0a0a0a"
                    strokeWidth={1}
                    onClick={() => onCellClick(i)}
                    className={myTurn ? "cursor-pointer" : ""}
                    data-testid={`tp-cell-${i}`}
                  />
                );
              })}
              {targets.map((m) => {
                const c = cellCentre(m.to, SIZE);
                const capture = !!state.board[m.to];
                return capture ? (
                  <circle key={m.to} cx={c.x} cy={c.y} r={15} fill="none" stroke="#22c55e" strokeWidth={3} pointerEvents="none" />
                ) : (
                  <circle key={m.to} cx={c.x} cy={c.y} r={6} fill="#22c55e" opacity={0.85} pointerEvents="none" />
                );
              })}
            </svg>
            {state.board.map((p, i) => {
              if (!p) return null;
              const c = cellCentre(i, SIZE);
              return (
                <div
                  key={`${i}-${p.color}-${p.type}`}
                  className="absolute pointer-events-none"
                  style={{
                    left: `${(c.x / SIZE) * 100}%`,
                    top: `${(c.y / SIZE) * 100}%`,
                    width: "5.2%",
                    height: "5.2%",
                    transform: "translate(-50%, -50%)",
                  }}
                >
                  <BoardPiece piece={p} heroImages={heroImages} villainImages={villainImages} />
                </div>
              );
            })}
          </div>

          {/* Side panel */}
          <div className="w-full lg:w-80 space-y-3">
            <div className="space-y-2">
              {([0, 1, 2] as TPColor[]).map((c) => {
                const st = TEAM_STYLE[c];
                const active = state.turn === c && !over && state.alive[c];
                return (
                  <div
                    key={c}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${st.border} ${active ? st.bg : "bg-zinc-900/50"} ${!state.alive[c] ? "opacity-40" : ""}`}
                    data-testid={`tp-team-${c}`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${st.dot} ${active ? "animate-pulse" : ""}`} />
                    <span className={`font-bold ${st.text}`}>{TEAM_NAMES[c]}</span>
                    <span className="text-xs text-muted-foreground">{c === HUMAN ? "(You)" : "(AI)"}</span>
                    <span className="ml-auto text-xs">
                      {!state.alive[c] ? (
                        <span className="flex items-center gap-1"><Skull className="w-3 h-3" /> Out</span>
                      ) : state.winner === c ? (
                        <span className="flex items-center gap-1 text-yellow-300"><Crown className="w-3 h-3" /> Winner</span>
                      ) : inCheck(state, c) ? (
                        <span className="text-red-400 font-bold">CHECK</span>
                      ) : active ? (
                        "To move"
                      ) : null}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={undo}
                disabled={!history.length || (!myTurn && !over)}
                data-testid="button-tp-undo"
              >
                <Undo2 className="w-4 h-4 mr-1" /> Undo Last Go
              </Button>
              <Button
                variant="outline"
                className="flex-1 border-red-500/60 text-red-400 hover:bg-red-500/10"
                onClick={() => {
                  setHistory((h) => [...h, state]);
                  setSelected(null);
                  setState(giveUp(state, HUMAN));
                }}
                disabled={over || !state.alive[HUMAN]}
                data-testid="button-tp-give-up"
              >
                <Flag className="w-4 h-4 mr-1" /> Give up
              </Button>
                            <Button variant="outline" className="flex-1" onClick={restart} data-testid="button-tp-restart">
                <RotateCcw className="w-4 h-4 mr-1" /> New Battle
              </Button>
            </div>

            <div className="rounded-lg border border-zinc-700 bg-zinc-900/60 p-2">
              <div className="text-xs font-bold text-muted-foreground mb-1">BATTLE LOG</div>
              <div ref={logRef} className="h-48 overflow-y-auto text-xs space-y-1 pr-1" data-testid="tp-log">
                {state.log.map((line, k) => (
                  <div key={k}>{line}</div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-zinc-700 bg-zinc-900/60 p-3 text-xs text-muted-foreground space-y-1">
              <div className="font-bold text-foreground">3-player rules</div>
              <p>Turns go Heroes → X-Men → Villains. Pieces move as in normal chess, but lines bend through the middle of the board.</p>
              <p>Diagonals through the very centre split two ways. Pawns promote to a Queen on any enemy back row.</p>
              <p>Checkmate a player (or capture their king) to knock them out. Last army standing wins.</p>
              <p>XP: win 300, draw 150, knocked out 0.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
