import { useEffect, useRef, useState } from "react";
import { MessageCircle, Mic, MicOff, Send, Volume2, VolumeX, ChevronDown, ChevronUp } from "lucide-react";
import { HERO_NAMES, isInCheck, type BoardState } from "@/lib/chess-engine";
import { personaForMode, replyTo, reactTo, type GameEvent } from "@/lib/villain-brain";

// Chat with the computer opponent: type or speak, and it talks back (out loud
// if sound is on). It also reacts to captures, checks and the end of the game.

interface Msg {
  from: "me" | "villain";
  text: string;
}

const VALUE: Record<string, number> = { pawn: 1, knight: 3, bishop: 3, copycat: 3, rook: 5, queen: 9, king: 0 };
const QUICK = ["Hello!", "Good move!", "You're going down!", "Are you scared?", "Tell me a joke"];

function counts(board: BoardState) {
  const c: Record<string, number> = {};
  for (const row of board) for (const p of row) if (p) c[p.color + p.type] = (c[p.color + p.type] ?? 0) + 1;
  return c;
}

export function VillainChat({
  gameMode,
  board,
  turn,
  isGameOver,
  winner,
}: {
  gameMode: string;
  board: BoardState;
  turn: "w" | "b";
  isGameOver: boolean;
  winner: string | null | undefined;
}) {
  const persona = personaForMode(gameMode);
  const [open, setOpen] = useState(true);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [listening, setListening] = useState(false);
  const [sound, setSound] = useState(() => {
    try {
      return localStorage.getItem("hbc_villain_voice") !== "off";
    } catch {
      return true;
    }
  });
  const listRef = useRef<HTMLDivElement>(null);
  const recog = useRef<any>(null);
  const prev = useRef<{ board: BoardState; over: boolean } | null>(null);
  const queue = useRef<ReturnType<typeof setTimeout>[]>([]);

  const SpeechRec: any = typeof window !== "undefined" ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null;
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

  const speak = (line: string) => {
    if (!sound || !canSpeak) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(line);
      u.pitch = persona.voice.pitch;
      u.rate = persona.voice.rate;
      u.lang = "en-GB";
      window.speechSynthesis.speak(u);
    } catch {}
  };

  const villainSays = (line: string, delay = 700 + Math.random() * 600) => {
    setTyping(true);
    const t = setTimeout(() => {
      setTyping(false);
      setMsgs((m) => [...m.slice(-40), { from: "villain", text: line }]);
      speak(line);
    }, delay);
    queue.current.push(t);
  };

  const react = (e: GameEvent, delay?: number) => villainSays(reactTo(e, persona), delay);

  // Greeting
  useEffect(() => {
    react({ kind: "start" }, 900);
    return () => {
      queue.current.forEach(clearTimeout);
      try {
        window.speechSynthesis?.cancel();
        recog.current?.abort?.();
      } catch {}
    };
  }, []);

  // React to what happens on the board
  useEffect(() => {
    const before = prev.current;
    prev.current = { board, over: isGameOver };
    if (!before) return;

    if (isGameOver && !before.over) {
      if (winner === "b") react({ kind: "iWin" }, 500);
      else if (winner === "w") react({ kind: "iLose" }, 500);
      else react({ kind: "draw" }, 500);
      return;
    }
    if (isGameOver) return;

    const a = counts(before.board);
    const b = counts(board);
    const lost = (color: "w" | "b") =>
      Object.keys(a)
        .filter((k) => k[0] === color && (b[k] ?? 0) < a[k])
        .map((k) => k.slice(1));
    const myLoss = lost("b"); // villain pieces you took
    const yourLoss = lost("w"); // your pieces the villain took

    if (isInCheck(board, "w") && turn === "w") react({ kind: "checkYou" });
    else if (isInCheck(board, "b") && turn === "b") react({ kind: "checkMe" });
    else if (myLoss.length) {
      const t = myLoss[0];
      if (VALUE[t] >= 3 || Math.random() < 0.35) react({ kind: "capturedMine", piece: HERO_NAMES[t as keyof typeof HERO_NAMES]?.b ?? t });
    } else if (yourLoss.length) {
      const t = yourLoss[0];
      if (VALUE[t] >= 3 || Math.random() < 0.35) react({ kind: "capturedYours", piece: HERO_NAMES[t as keyof typeof HERO_NAMES]?.w ?? t });
    }
  }, [board, isGameOver, winner, turn]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs.length, typing]);

  const send = (raw: string) => {
    const line = raw.trim().slice(0, 200);
    if (!line) return;
    setMsgs((m) => [...m.slice(-40), { from: "me", text: line }]);
    setText("");
    villainSays(replyTo(line, persona));
  };

  const toggleMic = () => {
    if (!SpeechRec) return;
    if (listening) {
      recog.current?.stop?.();
      return;
    }
    try {
      const r = new SpeechRec();
      r.lang = "en-GB";
      r.interimResults = false;
      r.maxAlternatives = 1;
      r.onresult = (ev: any) => send(ev.results?.[0]?.[0]?.transcript ?? "");
      r.onend = () => setListening(false);
      r.onerror = () => setListening(false);
      recog.current = r;
      setListening(true);
      r.start();
    } catch {
      setListening(false);
    }
  };

  const toggleSound = () => {
    const on = !sound;
    setSound(on);
    try {
      localStorage.setItem("hbc_villain_voice", on ? "on" : "off");
      if (!on) window.speechSynthesis?.cancel();
    } catch {}
  };

  return (
    <div className="fixed bottom-3 left-3 z-[70] w-[min(86vw,300px)]" data-testid="villain-chat">
      <div className="rounded-2xl border-2 bg-zinc-950/95 shadow-2xl overflow-hidden" style={{ borderColor: persona.colour + "99" }}>
        <div className="flex items-center gap-2 px-3 py-2" style={{ background: persona.colour + "22" }}>
          <MessageCircle className="w-4 h-4" style={{ color: persona.colour }} />
          <div className="flex-1 min-w-0 leading-tight">
            <div className="text-sm font-black truncate" style={{ color: persona.colour }}>{persona.name}</div>
            <div className="text-[10px] text-muted-foreground">{persona.title}</div>
          </div>
          {canSpeak && (
            <button onClick={toggleSound} className="text-muted-foreground hover:text-foreground" title={sound ? "Mute voice" : "Turn voice on"} data-testid="button-villain-sound">
              {sound ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          )}
          <button onClick={() => setOpen(!open)} className="text-muted-foreground hover:text-foreground" aria-label={open ? "Hide chat" : "Show chat"} data-testid="button-villain-chat-toggle">
            {open ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>

        {open && (
          <>
            <div ref={listRef} className="h-44 overflow-y-auto px-3 py-2 space-y-1.5 text-sm" data-testid="villain-chat-messages">
              {msgs.map((m, i) => (
                <div key={i} className={`flex ${m.from === "me" ? "justify-end" : "justify-start"}`}>
                  <span
                    className={`max-w-[85%] rounded-2xl px-3 py-1.5 leading-snug ${
                      m.from === "me" ? "bg-blue-600 text-white rounded-br-sm" : "bg-zinc-800 text-zinc-100 rounded-bl-sm"
                    }`}
                  >
                    {m.text}
                  </span>
                </div>
              ))}
              {typing && (
                <div className="flex justify-start">
                  <span className="rounded-2xl rounded-bl-sm bg-zinc-800 px-3 py-1.5 text-zinc-400 animate-pulse">{persona.name} is typing...</span>
                </div>
              )}
            </div>

            <div className="flex gap-1 overflow-x-auto px-2 pb-1.5" style={{ scrollbarWidth: "none" }}>
              {QUICK.map((q) => (
                <button
                  key={q}
                  onClick={() => send(q)}
                  className="shrink-0 rounded-full border border-zinc-700 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(text);
              }}
              className="flex gap-1.5 p-2 border-t border-zinc-800"
            >
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={`Say something to ${persona.name}...`}
                maxLength={200}
                className="flex-1 min-w-0 rounded-lg bg-zinc-900 border border-zinc-700 px-2.5 py-1.5 text-sm outline-none focus:border-zinc-500"
                data-testid="input-villain-chat"
              />
              {SpeechRec && (
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`rounded-lg px-2.5 ${listening ? "bg-red-600 text-white animate-pulse" : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"}`}
                  title={listening ? "Listening... tap to stop" : "Talk"}
                  data-testid="button-villain-mic"
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              )}
              <button type="submit" className="rounded-lg px-2.5 text-white" style={{ background: persona.colour }} title="Send" data-testid="button-villain-send">
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
