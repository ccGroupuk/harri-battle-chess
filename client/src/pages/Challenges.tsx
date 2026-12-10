import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { GameBoard, type MoveInfo } from "@/components/GameBoard";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { queryClient } from "@/lib/queryClient";
import { celebrateWin } from "@/lib/celebrate";
import { moveToUCI } from "@/lib/chess-engine";
import {
  PUZZLES,
  GOAL_TEXT,
  PLAYER_MOVES,
  XP_PER_STAR,
  startPosition,
  checkStep,
  playMove,
  starsFor,
  getPuzzle,
  type Puzzle,
  type PuzzleGoal,
} from "@shared/puzzles";
import { ArrowLeft, Star, Lock, Lightbulb, RotateCcw, Flame, CalendarDays, Target, ChevronRight, Check } from "lucide-react";

interface Progress {
  stars: Record<string, number>;
  daily: { day: string; puzzleId: string; done: boolean; stars: number; streak: number; xpIfSolved: number };
}

const SECTIONS: { goal: PuzzleGoal; title: string; blurb: string; colour: string }[] = [
  { goal: "mate1", title: "Checkmate in 1", blurb: "Find the one move that wins.", colour: "from-green-600 to-emerald-800" },
  { goal: "queen2", title: "Win the Queen", blurb: "Trap the Villains' Queen in two moves.", colour: "from-purple-600 to-fuchsia-800" },
  { goal: "mate2", title: "Checkmate in 2", blurb: "Plan two moves ahead.", colour: "from-red-600 to-orange-700" },
];

function Stars({ n, size = "w-4 h-4" }: { n: number; size?: string }) {
  return (
    <span className="inline-flex gap-0.5">
      {[1, 2, 3].map((i) => (
        <Star key={i} className={`${size} ${i <= n ? "fill-yellow-400 text-yellow-400" : "text-zinc-600"}`} />
      ))}
    </span>
  );
}

function longDate(day: string) {
  return new Date(day + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}

// ---------------------------------------------------------------------------
// Puzzle player
// ---------------------------------------------------------------------------

function PuzzlePlayer({
  puzzle,
  mode,
  bestStars,
  onExit,
  onNext,
}: {
  puzzle: Puzzle;
  mode: "level" | "daily";
  bestStars: number;
  onExit: () => void;
  onNext?: () => void;
}) {
  const { toast } = useToast();
  const { user } = useAuth();
  const [pos, setPos] = useState(() => startPosition(puzzle));
  const [moveNo, setMoveNo] = useState(1);
  const [moves, setMoves] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [usedHint, setUsedHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "info" | "bad" | "good" }>({ text: "Your move! You play the Heroes.", tone: "info" });
  const [result, setResult] = useState<null | { stars: number; earnedXp: number; streak?: number; alreadyDone?: boolean }>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timer.current), []);

  const restart = () => {
    clearTimeout(timer.current);
    setPos(startPosition(puzzle));
    setMoveNo(1);
    setMoves([]);
    setBusy(false);
    setResult(null);
    setMessage({ text: "Back to the start. Your move!", tone: "info" });
  };

  const finish = async (allMoves: string[]) => {
    const stars = starsFor(mistakes, usedHint);
    celebrateWin();
    try {
      const url = mode === "daily" ? "/api/challenges/daily/solve" : `/api/challenges/level/${puzzle.id}/solve`;
      const res = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moves: allMoves, stars }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Couldn't save");
      if (data.xp !== undefined && user) queryClient.setQueryData(["/api/user"], { ...user, xp: data.xp });
      queryClient.invalidateQueries({ queryKey: ["/api/challenges"] });
      queryClient.invalidateQueries({ queryKey: ["/api/leaderboard"] });
      setResult({ stars, earnedXp: data.earnedXp ?? 0, streak: data.streak, alreadyDone: data.alreadyDone });
    } catch (e: any) {
      setResult({ stars, earnedXp: 0 });
      toast({ title: "Solved! But your progress didn't save", description: e?.message, variant: "destructive" });
    }
  };

  const onRawMove = (m: MoveInfo) => {
    if (busy || result) return;
    const uci = moveToUCI(m.from[0], m.from[1], m.to[0], m.to[1], m.promotion);
    const step = checkStep(puzzle, pos, uci, moveNo);
    if (step.kind === "illegal" || step.kind === "wrong") {
      setMistakes((n) => n + 1);
      setMessage({ text: "Not quite! That doesn't win. Try another move.", tone: "bad" });
      return; // board stays where it was
    }
    const all = [...moves, uci];
    setMoves(all);
    if (step.kind === "solved") {
      setPos(step.pos);
      setMessage({ text: puzzle.goal === "queen2" ? "You won the Queen!" : "CHECKMATE!", tone: "good" });
      finish(all);
      return;
    }
    // Good first move: show it straight away, then the Villains reply
    setPos(playMove(pos, uci));
    setBusy(true);
    setMessage({ text: "Great move! The Villains are thinking...", tone: "good" });
    timer.current = setTimeout(() => {
      setPos(step.pos);
      setMoveNo((n) => n + 1);
      setBusy(false);
      setMessage({ text: "The Villains moved. Now finish it!", tone: "info" });
    }, 650);
  };

  const stars = result?.stars ?? 0;
  const tone = message.tone === "bad" ? "text-red-400" : message.tone === "good" ? "text-green-400" : "text-foreground";

  return (
    <div className="space-y-4" data-testid="puzzle-player">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onExit} data-testid="button-back-to-levels">
          <ArrowLeft className="w-4 h-4 mr-1" /> {mode === "daily" ? "Challenges" : "Levels"}
        </Button>
        {mode === "level" && bestStars > 0 && (
          <span className="text-xs text-muted-foreground flex items-center gap-1">Best: <Stars n={bestStars} size="w-3.5 h-3.5" /></span>
        )}
      </div>

      <div className="text-center space-y-1">
        <div className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase">
          {mode === "daily" ? "Daily Challenge" : `Level ${PUZZLES.findIndex((p) => p.id === puzzle.id) + 1}`}
        </div>
        <h2 className="text-2xl md:text-3xl font-black">{puzzle.title}</h2>
        <div className="inline-flex items-center gap-2 rounded-full bg-yellow-400/15 border border-yellow-400/40 px-4 py-1.5 text-yellow-300 font-bold">
          <Target className="w-4 h-4" /> {GOAL_TEXT[puzzle.goal]}
        </div>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_280px] gap-5 items-start">
        <div className="relative">
          <GameBoard board={pos.board} turn="w" onMove={() => undefined} onRawMove={onRawMove} disabled={busy || !!result} castlingRights={pos.rights} />
        </div>

        <div className="space-y-3">
          <div className={`rounded-xl border border-zinc-700 bg-zinc-900/70 p-4 text-center font-bold text-lg ${tone}`} data-testid="text-puzzle-message">
            {message.text}
            {PLAYER_MOVES[puzzle.goal] > 1 && !result && (
              <div className="text-xs text-muted-foreground font-normal mt-1">Move {moveNo} of {PLAYER_MOVES[puzzle.goal]}</div>
            )}
          </div>

          {result ? (
            <div className="rounded-2xl border-2 border-yellow-400/70 bg-gradient-to-b from-yellow-500/15 to-zinc-900 p-5 text-center space-y-3" data-testid="puzzle-result">
              <div className="text-2xl font-black text-yellow-300">Solved!</div>
              <Stars n={stars} size="w-10 h-10" />
              <div className="text-sm text-muted-foreground">
                {stars === 3 ? "Perfect, no mistakes!" : usedHint ? "You used a hint." : `${mistakes} wrong ${mistakes === 1 ? "try" : "tries"}.`}
              </div>
              {result.alreadyDone ? (
                <div className="text-sm">You've already done today's challenge.</div>
              ) : result.earnedXp > 0 ? (
                <div className="text-xl font-black text-yellow-300" data-testid="text-earned-xp">+{result.earnedXp} XP</div>
              ) : (
                <div className="text-sm text-muted-foreground">No new stars this time, so no extra XP.</div>
              )}
              {mode === "daily" && result.streak !== undefined && (
                <div className="flex items-center justify-center gap-1 text-orange-400 font-bold">
                  <Flame className="w-5 h-5" /> {result.streak}-day streak!
                </div>
              )}
              <div className="flex flex-col gap-2">
                {onNext && (
                  <Button onClick={onNext} className="bg-green-600 hover:bg-green-500 font-bold text-base py-5" data-testid="button-next-level">
                    Next level <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                )}
                {stars < 3 && mode === "level" && (
                  <Button variant="outline" onClick={() => { setMistakes(0); setUsedHint(false); restart(); }} data-testid="button-try-for-3">
                    Try again for 3 stars
                  </Button>
                )}
                <Button variant="ghost" onClick={onExit}>{mode === "daily" ? "Back to Challenges" : "Back to levels"}</Button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  onClick={() => setUsedHint(true)}
                  disabled={usedHint}
                  className="border-yellow-400/50 text-yellow-300"
                  data-testid="button-hint"
                >
                  <Lightbulb className="w-4 h-4 mr-1" /> Hint
                </Button>
                <Button variant="outline" onClick={restart} data-testid="button-restart-puzzle">
                  <RotateCcw className="w-4 h-4 mr-1" /> Restart
                </Button>
              </div>
              {usedHint && (
                <p className="rounded-lg bg-yellow-400/10 border border-yellow-400/40 p-3 text-sm text-yellow-200" data-testid="text-hint">
                  {puzzle.hint}
                </p>
              )}
              <div className="rounded-lg border border-zinc-800 p-3 text-xs text-muted-foreground space-y-1">
                <div className="flex justify-between"><span>Wrong tries</span><span className="font-bold text-foreground">{mistakes}</span></div>
                <div>3 stars: no mistakes and no hint. 2 stars: up to 2 mistakes or a hint.</div>
                {mode === "level" && <div>{XP_PER_STAR} XP for every new star.</div>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hub: daily challenge + level map
// ---------------------------------------------------------------------------

export default function Challenges() {
  const { data } = useQuery<Progress>({
    queryKey: ["/api/challenges"],
    queryFn: async () => {
      const res = await fetch("/api/challenges", { credentials: "include" });
      if (!res.ok) throw new Error("Couldn't load");
      return res.json();
    },
  });
  const [playing, setPlaying] = useState<{ id: string; mode: "level" | "daily" } | null>(null);
  const stars = data?.stars ?? {};
  const totalStars = Object.values(stars).reduce((a, b) => a + b, 0);
  const unlocked = (i: number) => i === 0 || (stars[PUZZLES[i - 1].id] ?? 0) > 0;
  const daily = data?.daily;
  const dailyPuzzle = useMemo(() => (daily ? getPuzzle(daily.puzzleId) : undefined), [daily?.puzzleId]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [playing?.id]);

  if (playing) {
    const puzzle = getPuzzle(playing.id)!;
    const i = PUZZLES.findIndex((p) => p.id === playing.id);
    const next = playing.mode === "level" && i + 1 < PUZZLES.length ? PUZZLES[i + 1] : null;
    return (
      <div className="min-h-screen bg-background text-foreground p-3 sm:p-6">
        <div className="max-w-5xl mx-auto">
          <PuzzlePlayer
            key={playing.id + playing.mode}
            puzzle={puzzle}
            mode={playing.mode}
            bestStars={stars[puzzle.id] ?? 0}
            onExit={() => setPlaying(null)}
            onNext={next ? () => setPlaying({ id: next.id, mode: "level" }) : undefined}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground p-3 sm:p-6" data-testid="page-challenges">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-2">
          <Link href="/">
            <Button variant="ghost" size="sm" data-testid="button-back-to-base">
              <ArrowLeft className="w-4 h-4 mr-1" /> Back to Base
            </Button>
          </Link>
          <h1 className="text-xl sm:text-3xl font-black tracking-wider flex items-center gap-2">
            <Target className="w-7 h-7 text-yellow-400" /> CHALLENGES
          </h1>
          <div className="flex items-center gap-1 font-bold text-yellow-300" data-testid="text-total-stars">
            <Star className="w-5 h-5 fill-yellow-400 text-yellow-400" /> {totalStars}/{PUZZLES.length * 3}
          </div>
        </div>

        {/* Daily challenge */}
        <section className="rounded-2xl border-2 border-orange-400/60 bg-gradient-to-br from-orange-500/15 via-zinc-900 to-zinc-900 p-5 flex flex-col sm:flex-row sm:items-center gap-4" data-testid="card-daily">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-orange-400 to-red-600 flex items-center justify-center shrink-0 shadow-lg">
            <CalendarDays className="w-9 h-9 text-white" />
          </div>
          <div className="flex-1 min-w-0 space-y-1">
            <div className="text-xs font-black tracking-[0.2em] text-orange-300 uppercase">Daily Challenge</div>
            <div className="text-xl font-black">{daily ? longDate(daily.day) : "Today"}</div>
            <div className="text-sm text-muted-foreground">
              {dailyPuzzle ? GOAL_TEXT[dailyPuzzle.goal] : "Loading..."} · everyone gets the same puzzle today
            </div>
            <div className="flex items-center gap-3 text-sm font-bold">
              <span className="flex items-center gap-1 text-orange-400"><Flame className="w-4 h-4" /> {daily?.streak ?? 0}-day streak</span>
              {!daily?.done && <span className="text-yellow-300">+{daily?.xpIfSolved ?? 100} XP</span>}
            </div>
          </div>
          {daily?.done ? (
            <div className="flex flex-col items-center gap-1 text-green-400 font-bold" data-testid="text-daily-done">
              <Check className="w-8 h-8" /> Done! Back tomorrow
            </div>
          ) : (
            <Button
              size="lg"
              disabled={!dailyPuzzle}
              onClick={() => daily && setPlaying({ id: daily.puzzleId, mode: "daily" })}
              className="text-lg font-black px-8 py-6 bg-gradient-to-r from-orange-500 to-red-600"
              data-testid="button-play-daily"
            >
              Play
            </Button>
          )}
        </section>

        {/* Levels */}
        {SECTIONS.map((sec) => {
          const levels = PUZZLES.map((p, i) => ({ p, i })).filter(({ p }) => p.goal === sec.goal);
          const got = levels.reduce((a, { p }) => a + (stars[p.id] ?? 0), 0);
          return (
            <section key={sec.goal} className="space-y-3">
              <div className="flex items-baseline justify-between px-1">
                <div>
                  <h2 className="text-lg font-black">{sec.title}</h2>
                  <p className="text-xs text-muted-foreground">{sec.blurb}</p>
                </div>
                <span className="text-sm text-yellow-300 font-bold flex items-center gap-1">
                  <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" /> {got}/{levels.length * 3}
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-7 gap-2.5">
                {levels.map(({ p, i }) => {
                  const open = unlocked(i);
                  const s = stars[p.id] ?? 0;
                  return (
                    <button
                      key={p.id}
                      disabled={!open}
                      onClick={() => setPlaying({ id: p.id, mode: "level" })}
                      className={`relative rounded-xl p-2.5 min-h-[92px] text-center flex flex-col items-center justify-between gap-1 border-2 transition ${
                        open
                          ? `bg-gradient-to-br ${sec.colour} border-white/15 hover:-translate-y-0.5 hover:border-white/40`
                          : "bg-zinc-900 border-zinc-800 opacity-60 cursor-not-allowed"
                      }`}
                      title={p.title}
                      data-testid={`level-${p.id}`}
                    >
                      <span className="text-2xl font-black leading-none">{open ? i + 1 : <Lock className="w-6 h-6 text-zinc-500" />}</span>
                      <span className="text-[10px] leading-tight line-clamp-2 opacity-90">{open ? p.title : "Locked"}</span>
                      {open && <Stars n={s} size="w-3.5 h-3.5" />}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
        <p className="text-xs text-muted-foreground text-center">
          Finish a level to unlock the next one. {XP_PER_STAR} XP per star. The daily challenge gives 100 XP, plus 20 for every day of your streak (up to +200).
        </p>
      </div>
    </div>
  );
}
