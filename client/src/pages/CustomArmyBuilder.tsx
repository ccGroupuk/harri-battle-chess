import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, Play, Shield, Skull, AlertTriangle, Copy, Shuffle, CheckCircle2, XCircle } from "lucide-react";
import { PieceType, PieceColor, Piece } from "@shared/schema";
import { useCreateGame } from "@/hooks/use-game";
import { PieceIcon, PIECE_NAMES } from "@/components/PieceIcon";
import { useToast } from "@/hooks/use-toast";

const AVAILABLE_PIECES: PieceType[] = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king', 'copycat'];
const STANDARD_BACK: PieceType[] = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];

// Each army is 2 rows of 8: [0] = back row, [1] = front row.
type Army = (Piece | null)[][];

const emptyArmy = (): Army => [Array(8).fill(null), Array(8).fill(null)];

const standardArmy = (color: PieceColor): Army => [
  STANDARD_BACK.map((type) => ({ type, color })),
  Array(8).fill(null).map(() => ({ type: 'pawn' as PieceType, color })),
];

const recolour = (army: Army, color: PieceColor): Army =>
  army.map((row) => row.map((p) => (p ? { ...p, color } : null)));

// A random but sensible army: one king in the back row, the rest picked at random.
function randomArmy(color: PieceColor): Army {
  const pool: PieceType[] = ['pawn', 'pawn', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'copycat'];
  const pick = () => pool[Math.floor(Math.random() * pool.length)];
  const back: (Piece | null)[] = Array(8).fill(null).map(() => ({ type: pick(), color }));
  const front: (Piece | null)[] = Array(8).fill(null).map(() => ({ type: Math.random() < 0.6 ? 'pawn' : pick(), color }));
  back[2 + Math.floor(Math.random() * 4)] = { type: 'king', color };
  return [back, front];
}

function checkArmy(army: Army) {
  let pieces = 0;
  let kings = 0;
  army.forEach((row) => row.forEach((p) => {
    if (p) {
      pieces++;
      if (p.type === 'king') kings++;
    }
  }));
  const problems: string[] = [];
  if (pieces !== 16) problems.push(`${pieces} of 16 pieces placed`);
  if (kings !== 1) problems.push(kings === 0 ? 'needs a King' : `${kings} Kings (only 1 allowed)`);
  return { pieces, kings, ok: problems.length === 0, problems };
}

export default function CustomArmyBuilder() {
  const [, setLocation] = useLocation();
  const createGame = useCreateGame();
  const { toast } = useToast();

  const [team, setTeam] = useState<PieceColor>('w');
  const [selectedPieceType, setSelectedPieceType] = useState<PieceType>('pawn');
  const [heroes, setHeroes] = useState<Army>(emptyArmy);
  const [villains, setVillains] = useState<Army>(() => standardArmy('b'));

  const army = team === 'w' ? heroes : villains;
  const setArmy = team === 'w' ? setHeroes : setVillains;
  const heroCheck = checkArmy(heroes);
  const villainCheck = checkArmy(villains);
  const teamName = team === 'w' ? 'Heroes' : 'Villains';

  const handleCellClick = (r: number, c: number) => {
    const next = army.map((row) => [...row]);
    // Clicking the same piece type again removes it
    next[r][c] = next[r][c]?.type === selectedPieceType ? null : { type: selectedPieceType, color: team };
    setArmy(next);
  };

  const startGame = async (mode: 'custom' | 'ai_medium') => {
    for (const [name, chk] of [['Heroes', heroCheck], ['Villains', villainCheck]] as const) {
      if (!chk.ok) {
        toast({ title: `${name} army isn't ready`, description: chk.problems.join(', '), variant: 'destructive' });
        setTeam(name === 'Heroes' ? 'w' : 'b');
        return;
      }
    }
    // Board rows: 0-1 Villains (back, front), 2-5 empty, 6-7 Heroes (front, back)
    const fullBoard = [
      villains[0].map((p) => (p ? { ...p } : null)),
      villains[1].map((p) => (p ? { ...p } : null)),
      Array(8).fill(null),
      Array(8).fill(null),
      Array(8).fill(null),
      Array(8).fill(null),
      heroes[1].map((p) => (p ? { ...p } : null)),
      heroes[0].map((p) => (p ? { ...p } : null)),
    ];
    try {
      const game = await createGame.mutateAsync({ gameMode: mode, board: fullBoard as any });
      setLocation(`/game/${game.id}`);
    } catch (e) {
      console.error(e);
    }
  };

  // Show rows the way they sit on the board: Heroes' front row faces up, Villains' faces down.
  const rowOrder = team === 'w' ? [1, 0] : [0, 1];
  const rowLabel = (r: number) => (r === 0 ? 'Back row' : 'Front row');

  const StatusChip = ({ name, color, chk }: { name: string; color: PieceColor; chk: ReturnType<typeof checkArmy> }) => (
    <button
      onClick={() => setTeam(color)}
      className={`flex items-center gap-2 rounded-xl border-2 px-4 py-2.5 font-bold transition ${
        team === color
          ? color === 'w' ? 'border-blue-400 bg-blue-500/20' : 'border-red-500 bg-red-500/20'
          : 'border-zinc-700 hover:border-zinc-500'
      }`}
      data-testid={`tab-army-${color}`}
    >
      {color === 'w' ? <Shield className="w-5 h-5 text-blue-400" /> : <Skull className="w-5 h-5 text-red-400" />}
      <span>{name}</span>
      {chk.ok ? (
        <CheckCircle2 className="w-4 h-4 text-green-400" />
      ) : (
        <span className="flex items-center gap-1 text-xs font-normal text-yellow-300">
          <XCircle className="w-4 h-4" /> {chk.pieces}/16
        </span>
      )}
    </button>
  );

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-border bg-card/50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => setLocation('/')}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex items-center gap-2">
            <Shield className="w-6 h-6 text-primary" />
            <h1 className="text-xl font-comic font-bold">CUSTOM ARMY BUILDER</h1>
          </div>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => startGame('custom')} disabled={createGame.isPending} className="font-bold" data-testid="button-vs-player">
            <Play className="w-4 h-4 mr-2" />
            VS PLAYER
          </Button>
          <Button onClick={() => startGame('ai_medium')} disabled={createGame.isPending} className="font-bold bg-green-600 hover:bg-green-700" data-testid="button-vs-ai">
            <Play className="w-4 h-4 mr-2" />
            VS AI
          </Button>
        </div>
      </div>

      <div className="flex-1 flex flex-col md:flex-row p-4 gap-6 max-w-6xl mx-auto w-full">
        {/* Left column: which army + piece palette */}
        <div className="md:w-1/3 flex flex-col gap-4">
          <Card className="p-4 bg-card/80 border-border space-y-3">
            <h2 className="text-lg font-bold">1. Choose an army to build</h2>
            <div className="flex flex-wrap gap-2">
              <StatusChip name="Heroes" color="w" chk={heroCheck} />
              <StatusChip name="Villains" color="b" chk={villainCheck} />
            </div>
            <p className="text-xs text-muted-foreground">
              Both armies need exactly 16 pieces and 1 King. In VS AI, the computer plays the Villains army you build.
            </p>
          </Card>

          <Card className="p-4 bg-card/80 border-border">
            <h2 className="text-lg font-bold mb-4">2. Select a piece</h2>
            <div className="grid grid-cols-3 gap-2">
              {AVAILABLE_PIECES.map((type) => (
                <button
                  key={type}
                  onClick={() => setSelectedPieceType(type)}
                  className={`p-2 flex flex-col items-center justify-center gap-2 rounded-lg border-2 transition-all ${
                    selectedPieceType === type
                      ? 'border-primary bg-primary/20 ring-2 ring-primary/50'
                      : 'border-border/50 hover:border-primary/50 bg-background/50'
                  }`}
                  data-testid={`palette-${type}`}
                >
                  <div className="w-10 h-10 pointer-events-none">
                    <PieceIcon piece={{ type, color: team }} />
                  </div>
                  <span className="text-xs font-semibold">{PIECE_NAMES[type]}</span>
                </button>
              ))}
            </div>

            <div className="mt-6 p-3 rounded bg-accent/20 border border-accent text-sm text-muted-foreground flex gap-3">
              <AlertTriangle className="w-5 h-5 text-accent shrink-0" />
              <p>
                Pick a piece, then tap the slots on the right to place it. Tap a piece again to remove it.
              </p>
            </div>
          </Card>
        </div>

        {/* Right column: the grid for the chosen army */}
        <div className="md:w-2/3 flex flex-col items-center justify-center">
          <Card className={`p-6 sm:p-8 bg-zinc-900 shadow-2xl relative overflow-hidden border-2 ${team === 'w' ? 'border-blue-500/50' : 'border-red-500/50'}`}>
            <div className="absolute inset-0 bg-[url('/assets/hero.png')] opacity-10 bg-cover bg-center pointer-events-none" />

            <h2 className={`text-2xl font-bold mb-1 text-center font-comic drop-shadow-lg relative z-10 ${team === 'w' ? 'text-blue-300' : 'text-red-300'}`}>
              3. Place your {teamName}
            </h2>
            <p className="text-center text-xs text-zinc-400 mb-4 relative z-10">
              {team === 'w' ? 'Heroes start at the bottom of the board.' : 'Villains start at the top of the board.'}
            </p>

            <div className="flex flex-col gap-1 relative z-10 p-2 bg-zinc-800 rounded-lg shadow-inner">
              {rowOrder.map((rIndex) => (
                <div key={rIndex} className="flex items-center gap-2">
                  <span className="hidden sm:block w-16 text-right text-[11px] text-zinc-400">{rowLabel(rIndex)}</span>
                  <div className="flex gap-1">
                    {army[rIndex].map((cell, cIndex) => {
                      const isDark = (rIndex + cIndex) % 2 === 1;
                      return (
                        <button
                          key={cIndex}
                          onClick={() => handleCellClick(rIndex, cIndex)}
                          className={`w-10 h-10 sm:w-16 sm:h-16 flex items-center justify-center transition-colors border-2 hover:border-primary/50
                            ${isDark ? 'bg-zinc-700/80' : 'bg-zinc-600/80'}
                            ${!cell ? 'border-dashed border-zinc-500/30' : 'border-transparent'}
                          `}
                          data-testid={`slot-${team}-${rIndex}-${cIndex}`}
                        >
                          {cell && (
                            <div className="w-8 h-8 sm:w-12 sm:h-12 pointer-events-none">
                              <PieceIcon piece={cell} />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap justify-center gap-2 relative z-10">
              <Button size="sm" variant="outline" onClick={() => setArmy(emptyArmy())} data-testid="button-clear">Clear</Button>
              <Button size="sm" variant="outline" onClick={() => setArmy(standardArmy(team))} data-testid="button-default">Normal set</Button>
              <Button size="sm" variant="outline" onClick={() => setArmy(randomArmy(team))} data-testid="button-random">
                <Shuffle className="w-4 h-4 mr-1" /> Random
              </Button>
              {team === 'b' ? (
                <Button size="sm" variant="outline" onClick={() => setVillains(recolour(heroes, 'b'))} data-testid="button-copy-heroes">
                  <Copy className="w-4 h-4 mr-1" /> Copy Heroes' layout
                </Button>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setHeroes(recolour(villains, 'w'))} data-testid="button-copy-villains">
                  <Copy className="w-4 h-4 mr-1" /> Copy Villains' layout
                </Button>
              )}
            </div>

            {!(team === 'w' ? heroCheck : villainCheck).ok && (
              <p className="mt-3 text-center text-sm text-yellow-300 relative z-10" data-testid="text-army-problems">
                {teamName}: {(team === 'w' ? heroCheck : villainCheck).problems.join(', ')}
              </p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
