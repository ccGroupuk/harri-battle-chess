import { useCreateGame } from "@/hooks/use-game";
import { useLocation, Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Shield, Skull, Zap, LogOut, LogIn, Star } from "lucide-react";
import {
  ComputerIcon,
  SmashIcon,
  OnlineIcon,
  TwoPlayersIcon,
  ThreePlayerIcon,
  CustomArmyIcon,
  StudioIcon,
  MarketIcon,
  ShopIcon,
  TrophyIcon,
  HowToPlayIcon,
  FriendsIcon,
  ChallengeIcon,
} from "@/components/HomeIcons";
import { useAuth } from "@/hooks/use-auth";
import { getActiveHoliday } from "@/lib/season";
import { HolidayHat } from "@/components/HolidayTheme";
import { useState, type ReactNode } from "react";
import { GameMode } from "@shared/schema";

type Accent = "blue" | "green" | "purple" | "yellow" | "orange" | "pink" | "emerald" | "red" | "sky";

const ACCENTS: Record<Accent, { icon: string; ring: string; text: string; glow: string }> = {
  blue: { icon: "from-blue-500 to-blue-700", ring: "hover:border-blue-400/70", text: "text-blue-300", glow: "rgba(59,130,246,0.45)" },
  green: { icon: "from-green-500 to-green-700", ring: "hover:border-green-400/70", text: "text-green-300", glow: "rgba(34,197,94,0.45)" },
  purple: { icon: "from-purple-500 to-purple-700", ring: "hover:border-purple-400/70", text: "text-purple-300", glow: "rgba(168,85,247,0.45)" },
  yellow: { icon: "from-yellow-400 to-amber-600", ring: "hover:border-yellow-400/70", text: "text-yellow-300", glow: "rgba(234,179,8,0.45)" },
  orange: { icon: "from-orange-500 to-orange-700", ring: "hover:border-orange-400/70", text: "text-orange-300", glow: "rgba(249,115,22,0.45)" },
  pink: { icon: "from-pink-500 to-pink-700", ring: "hover:border-pink-400/70", text: "text-pink-300", glow: "rgba(236,72,153,0.45)" },
  emerald: { icon: "from-emerald-500 to-emerald-700", ring: "hover:border-emerald-400/70", text: "text-emerald-300", glow: "rgba(16,185,129,0.45)" },
  red: { icon: "from-red-500 to-red-700", ring: "hover:border-red-400/70", text: "text-red-300", glow: "rgba(239,68,68,0.45)" },
  sky: { icon: "from-sky-500 to-sky-700", ring: "hover:border-sky-400/70", text: "text-sky-300", glow: "rgba(14,165,233,0.45)" },
};

function Tile({
  icon: Icon,
  title,
  description,
  accent,
  onClick,
  href,
  busy,
  testId,
  children,
}: {
  icon: (props: { className?: string }) => ReactNode;
  title: string;
  description: string;
  accent: Accent;
  onClick?: () => void;
  href?: string;
  busy?: boolean;
  testId: string;
  children?: ReactNode;
}) {
  const a = ACCENTS[accent];
  const body = (
    <div
      role={children ? undefined : "button"}
      tabIndex={children ? undefined : 0}
      onClick={children ? undefined : onClick}
      onKeyDown={(e) => {
        if (!children && onClick && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onClick();
        }
      }}
      className={`group h-full min-h-[104px] md:min-h-[120px] flex items-center gap-4 md:gap-5 rounded-2xl border-2 border-white/10 bg-zinc-900/70 p-5 md:p-6 text-left transition-all duration-200 ${a.ring} ${
        children ? "" : "cursor-pointer hover:-translate-y-0.5 hover:bg-zinc-800/80"
      }`}
      data-testid={testId}
    >
      <div
        className="relative shrink-0 w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-zinc-800 ring-1 ring-white/10 p-1.5 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-3"
        style={{ boxShadow: `0 0 18px ${a.glow}` }}
      >
        <Icon className="w-full h-full" />
        {busy && (
          <div className="absolute inset-0 rounded-2xl bg-black/60 flex items-center justify-center">
            <Zap className="w-8 h-8 text-yellow-300 animate-spin" />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="font-black text-xl md:text-2xl leading-tight">{title}</div>
        <div className="text-sm md:text-base text-muted-foreground mt-1">{description}</div>
        {children}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-2 px-1">
        <h2 className="text-base md:text-lg font-black tracking-[0.2em] text-muted-foreground uppercase">{title}</h2>
        {hint && <span className="text-sm text-yellow-300/90 font-bold">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

const AI_LEVELS: { mode: GameMode; label: string; cls: string }[] = [
  { mode: "ai_easy", label: "Easy", cls: "bg-green-600 hover:bg-green-500" },
  { mode: "ai_medium", label: "Medium", cls: "bg-yellow-600 hover:bg-yellow-500" },
  { mode: "ai_hard", label: "Hard", cls: "bg-red-600 hover:bg-red-500" },
];

export default function Home() {
  const [, setLocation] = useLocation();
  const createGame = useCreateGame();
  const { logoutMutation, user, isGuest, exitGuest } = useAuth();
  const [starting, setStarting] = useState<GameMode | null>(null);
  const [holiday] = useState(() => getActiveHoliday());

  const start = async (mode: GameMode) => {
    if (createGame.isPending) return;
    setStarting(mode);
    try {
      const game = await createGame.mutateAsync({ gameMode: mode });
      setLocation(`/game/${game.id}`);
    } catch (e) {
      console.error(e);
      setStarting(null);
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-background">
      {/* Background */}
      <div className="absolute inset-0 pointer-events-none z-0">
        <img src="/assets/hero.png" alt="" className="w-full h-full object-cover opacity-25" />
        <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-background/80 to-background" />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto px-4 py-5 md:py-8 space-y-8">
        {/* Top bar: who you are */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 rounded-full bg-zinc-900/80 border border-white/10 pl-3 pr-4 py-1.5" data-testid="home-player">
            <Star className="w-4 h-4 text-yellow-400" />
            <span className="font-bold text-sm">{isGuest ? "Guest" : user?.name ?? "Player"}</span>
            {!isGuest && (
              <span className="text-yellow-300 font-bold text-sm" data-testid="home-xp">
                {(user?.xp ?? 0).toLocaleString()} XP
              </span>
            )}
          </div>
          {isGuest ? (
            <Button size="sm" onClick={exitGuest} className="font-bold" data-testid="button-guest-login">
              <LogIn className="w-4 h-4 mr-1.5" /> Log in
            </Button>
          ) : (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => logoutMutation.mutate()}
            disabled={logoutMutation.isPending}
            className="text-muted-foreground hover:text-destructive"
            data-testid="button-sign-out"
          >
            <LogOut className="w-4 h-4 mr-1.5" /> Sign out
          </Button>
          )}
        </div>

        {/* Title */}
        <header className="text-center space-y-1">
          <div className="flex justify-center items-center gap-3">
            <Shield className="w-8 h-8 text-blue-500" />
            <span className="text-sm font-bold text-muted-foreground">VS</span>
            <Skull className="w-8 h-8 text-red-500" />
          </div>
          <h1 className="relative inline-block text-4xl md:text-6xl font-comic text-transparent bg-clip-text bg-gradient-to-r from-red-600 via-yellow-500 to-blue-600 drop-shadow-2xl">
            {holiday?.hat && (
              <HolidayHat hat={holiday.hat} className="absolute -top-6 -left-6 md:-top-9 md:-left-9 w-12 h-9 md:w-[4.5rem] md:h-14 -rotate-[18deg]" />
            )}
            HARRI BATTLE CHESS
          </h1>
          {holiday ? (
            <p className="text-base md:text-lg font-bold" data-testid="text-holiday-greeting">
              <span style={{ color: holiday.greetingColours[0] }}>{holiday.greeting[0]}</span>{" "}
              <span style={{ color: holiday.greetingColours[1] }}>{holiday.greeting[1]}</span>{" "}
              <span className="text-muted-foreground font-normal text-sm">{holiday.tagline}</span>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Heroes vs Villains. Pick a battle to start.</p>
          )}
        </header>

        {/* PLAY */}
        <Section title="Play" hint={isGuest ? "Log in to earn XP" : "Win 300 XP · Draw 150 XP"}>
          <div className="grid md:grid-cols-2 gap-4">
            <Tile icon={ComputerIcon} title="Vs Computer" description="Practise against the AI. Choose how tough:" accent="green" testId="tile-ai">
              <div className="flex gap-2 mt-3">
                {AI_LEVELS.map((l) => (
                  <button
                    key={l.mode}
                    onClick={() => start(l.mode)}
                    disabled={createGame.isPending}
                    className={`flex-1 rounded-xl px-3 py-3 md:py-4 text-base md:text-lg font-black text-white transition ${l.cls} disabled:opacity-60`}
                    data-testid={`mode-${l.mode}`}
                  >
                    {starting === l.mode ? "..." : l.label}
                  </button>
                ))}
              </div>
            </Tile>
            <Tile
              icon={SmashIcon}
              title="Harri Smash"
              description="Take on the champion at full strength"
              accent="purple"
              onClick={() => start("harri_smash")}
              busy={starting === "harri_smash"}
              testId="mode-harri_smash"
            />
            {!isGuest && <Tile
              icon={OnlineIcon}
              title="Online Match"
              description="Play a random opponent on another device"
              accent="emerald"
              href="/online"
              testId="button-play-online"
            />}
            <Tile
              icon={TwoPlayersIcon}
              title="Two Players"
              description="Take turns on this device"
              accent="blue"
              onClick={() => start("local")}
              busy={starting === "local"}
              testId="mode-local"
            />
            <Tile
              icon={ThreePlayerIcon}
              title="3-Player Battle"
              description="Heroes vs X-Men vs Villains on a 6-sided board"
              accent="yellow"
              href="/three-player"
              testId="button-three-player"
            />
            {!isGuest && <Tile
              icon={ChallengeIcon}
              title="Challenges"
              description="Puzzle levels and a new daily challenge"
              accent="red"
              href="/challenges"
              testId="button-challenges"
            />}
            <Tile
              icon={CustomArmyIcon}
              title="Custom Army"
              description="Pick your own 16 pieces, then fight"
              accent="orange"
              href="/custom-army"
              testId="mode-custom"
            />
          </div>
        </Section>

        {/* CREATE & COLLECT */}
        {!isGuest && <Section title="Create & Collect">
          <div className="grid md:grid-cols-3 gap-4">
            <Tile icon={StudioIcon} title="Piece Studio" description="Draw your own pieces" accent="pink" href="/piece-studio" testId="button-piece-studio" />
            <Tile icon={MarketIcon} title="Artist Market" description="Buy and sell piece packs" accent="emerald" href="/market" testId="button-artist-market" />
            <Tile icon={ShopIcon} title="Shop" description="Boards and piece styles" accent="purple" href="/shop" testId="button-shop" />
          </div>
        </Section>}

        {/* MORE */}
        <Section title="More">
          <div className="grid sm:grid-cols-3 gap-4">
            {!isGuest && <Tile icon={FriendsIcon} title="Friends" description="Add, challenge and gift XP" accent="sky" href="/friends" testId="button-friends" />}
            {!isGuest && <Tile icon={TrophyIcon} title="Leaderboard" description="Top players and XP" accent="yellow" href="/leaderboard" testId="button-leaderboard" />}
            <Tile icon={HowToPlayIcon} title="How to Play" description="Learn the moves" accent="sky" href="/tutorial" testId="button-tutorial" />
          </div>
        </Section>
      </div>
    </div>
  );
}
