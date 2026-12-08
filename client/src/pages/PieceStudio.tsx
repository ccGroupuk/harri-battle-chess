import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { PieceIcon, PIECE_NAMES } from "@/components/PieceIcon";
import { HERO_NAMES } from "@/lib/chess-engine";
import { useToast } from "@/hooks/use-toast";
import { useCreateGame } from "@/hooks/use-game";
import {
  useMyDrawings,
  useSavePieceDrawing,
  useSetDrawingsEnabled,
  type DrawingColor,
} from "@/hooks/use-drawings";
import {
  floodFill,
  hexToRgba,
  exportDrawing,
  isBlank,
  loadImage,
  svgElementToDataUrl,
} from "@/lib/drawing-tools";
import {
  ArrowLeft,
  Brush,
  Eraser,
  PaintBucket,
  Undo2,
  Trash2,
  Save,
  ImageDown,
  RotateCcw,
  Swords,
  Palette,
  Store,
} from "lucide-react";

const CANVAS_SIZE = 192;
const TYPES = ["king", "queen", "rook", "bishop", "knight", "pawn", "copycat"] as const;
type PType = (typeof TYPES)[number];
type Tool = "pen" | "eraser" | "fill";

const PALETTE = [
  "#000000", "#ffffff", "#9ca3af", "#ef4444", "#f97316", "#facc15",
  "#22c55e", "#14b8a6", "#3b82f6", "#1e3a8a", "#a855f7", "#ec4899",
  "#7c2d12", "#fcd34d", "#10b981", "#64748b",
];
const SIZES = [2, 5, 10, 18];
const MAX_UNDO = 30;

const keyOf = (c: DrawingColor, t: PType) => `${c}_${t}`;

export default function PieceStudio() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const createGame = useCreateGame();
  const { data: mine, isLoading } = useMyDrawings();
  const saveDrawing = useSavePieceDrawing();
  const setEnabled = useSetDrawingsEnabled();

  const [side, setSide] = useState<DrawingColor>("w");
  const [ptype, setPtype] = useState<PType>("king");
  const [tool, setTool] = useState<Tool>("pen");
  const [colour, setColour] = useState("#3b82f6");
  const [size, setSize] = useState(5);
  const [dirty, setDirty] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const originalArtRef = useRef<HTMLDivElement>(null);
  const undoStack = useRef<ImageData[]>([]);
  const drawing = useRef(false);
  const loadToken = useRef(0);
  const lastPt = useRef<{ x: number; y: number } | null>(null);
  const currentKey = keyOf(side, ptype);

  const ctx = () => canvasRef.current!.getContext("2d", { willReadFrequently: true })!;

  const pushUndo = () => {
    const c = ctx();
    undoStack.current.push(c.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE));
    if (undoStack.current.length > MAX_UNDO) undoStack.current.shift();
  };

  // Load the selected slot into the canvas: unsaved draft, else saved drawing, else blank.
  const loadSlot = useCallback(
    async (key: string) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const token = ++loadToken.current;
      const c = canvas.getContext("2d", { willReadFrequently: true })!;
      c.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      undoStack.current = [];
      const src = draftsRef.current[key] ?? mine?.drawings?.[key];
      if (src) {
        try {
          const img = await loadImage(src);
          if (token !== loadToken.current) return; // a different piece was picked meanwhile
          c.drawImage(img, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
        } catch {}
      }
      setDirty(!!draftsRef.current[key]);
    },
    [mine],
  );

  useEffect(() => {
    if (!isLoading) loadSlot(currentKey);
  }, [currentKey, isLoading, loadSlot]);

  const selectSlot = (c: DrawingColor, t: PType) => {
    if (dirty && canvasRef.current) {
      const url = canvasRef.current.toDataURL("image/png");
      setDrafts((d) => ({ ...d, [currentKey]: url }));
    }
    setSide(c);
    setPtype(t);
  };

  const pointFromEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_SIZE,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_SIZE,
    };
  };

  const strokeTo = (p: { x: number; y: number }) => {
    const c = ctx();
    const from = lastPt.current ?? p;
    c.save();
    c.globalCompositeOperation = tool === "eraser" ? "destination-out" : "source-over";
    c.strokeStyle = colour;
    c.fillStyle = colour;
    c.lineWidth = size;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(from.x, from.y);
    c.lineTo(p.x + 0.01, p.y + 0.01);
    c.stroke();
    c.restore();
    lastPt.current = p;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const p = pointFromEvent(e);
    pushUndo();
    setDirty(true);
    if (tool === "fill") {
      const c = ctx();
      const img = c.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      floodFill(img.data, CANVAS_SIZE, CANVAS_SIZE, p.x, p.y, hexToRgba(colour));
      c.putImageData(img, 0, 0);
      return;
    }
    canvasRef.current!.setPointerCapture(e.pointerId);
    drawing.current = true;
    lastPt.current = null;
    strokeTo(p);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    strokeTo(pointFromEvent(e));
  };

  const endStroke = () => {
    drawing.current = false;
    lastPt.current = null;
  };

  const undo = () => {
    const prev = undoStack.current.pop();
    if (prev) {
      ctx().putImageData(prev, 0, 0);
      setDirty(true);
    }
  };

  const clear = () => {
    pushUndo();
    ctx().clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    setDirty(true);
  };

  const startFromOriginal = async () => {
    const svg = originalArtRef.current?.querySelector("svg");
    if (!svg) return;
    try {
      const img = await loadImage(svgElementToDataUrl(svg as SVGSVGElement, CANVAS_SIZE));
      pushUndo();
      const c = ctx();
      c.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      c.drawImage(img, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
      setDirty(true);
    } catch {
      toast({ title: "Couldn't copy the original art", variant: "destructive" });
    }
  };

  const save = async () => {
    const canvas = canvasRef.current!;
    if (isBlank(canvas)) {
      toast({ title: "Nothing to save", description: "Draw something first, or use 'Use normal art' to remove a drawing." });
      return;
    }
    const image = exportDrawing(canvas);
    if (!image) {
      toast({ title: "Drawing too detailed", description: "Try fewer colours or bigger shapes.", variant: "destructive" });
      return;
    }
    try {
      await saveDrawing.mutateAsync({ color: side, type: ptype, image });
      setDrafts((d) => {
        const n = { ...d };
        delete n[currentKey];
        return n;
      });
      setDirty(false);
      toast({ title: `${HERO_NAMES[ptype][side]} saved!` });
    } catch (err: any) {
      toast({ title: "Save failed", description: err?.message, variant: "destructive" });
    }
  };

  const removeDrawing = async () => {
    try {
      await saveDrawing.mutateAsync({ color: side, type: ptype, image: null });
      setDrafts((d) => {
        const n = { ...d };
        delete n[currentKey];
        return n;
      });
      ctx().clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      undoStack.current = [];
      setDirty(false);
      toast({ title: `${HERO_NAMES[ptype][side]} is back to normal art` });
    } catch (err: any) {
      toast({ title: "Couldn't remove drawing", description: err?.message, variant: "destructive" });
    }
  };

  const testInBattle = async () => {
    try {
      const game = await createGame.mutateAsync({ gameMode: "ai_easy" });
      setLocation(`/game/${game.id}`);
    } catch {}
  };

  const savedCount = Object.keys(mine?.drawings ?? {}).length;
  const enabled = mine?.enabled ?? true;

  return (
    <div className="min-h-screen bg-background text-foreground p-3 sm:p-6" data-testid="page-piece-studio">
      <div className="max-w-6xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Link href="/">
            <Button variant="ghost" size="sm" data-testid="button-back-to-base">
              <ArrowLeft className="w-4 h-4 mr-1" /> Back to Base
            </Button>
          </Link>
          <h1 className="text-xl sm:text-3xl font-black tracking-wider flex items-center gap-2">
            <Palette className="w-6 h-6 text-pink-400" /> PIECE STUDIO
          </h1>
          <div className="w-24" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-700 bg-zinc-900/60 px-4 py-3">
          <label className="flex items-center gap-3 cursor-pointer">
            <Switch
              checked={enabled}
              onCheckedChange={(v) => setEnabled.mutate(v)}
              disabled={setEnabled.isPending}
              data-testid="switch-use-drawings"
            />
            <span className="font-bold">Use my drawings in games</span>
          </label>
          <span className="text-sm text-muted-foreground" data-testid="text-saved-count">
            {savedCount} of 14 pieces drawn
          </span>
          <Link href="/market">
            <Button variant="outline" className="border-emerald-400/50 text-emerald-400" data-testid="button-go-to-market">
              <Store className="w-4 h-4 mr-2" /> Sell in the Artist Market
            </Button>
          </Link>
          <Button onClick={testInBattle} disabled={createGame.isPending} data-testid="button-test-in-battle"
            className="bg-gradient-to-r from-red-600 to-red-800 border border-red-400">
            <Swords className="w-4 h-4 mr-2" /> Test in a battle
          </Button>
        </div>

        <div className="grid lg:grid-cols-[1fr_auto] gap-6">
          {/* Piece picker */}
          <div className="space-y-4">
            {(["w", "b"] as DrawingColor[]).map((c) => (
              <div key={c}>
                <div className={`text-sm font-bold mb-2 ${c === "w" ? "text-blue-300" : "text-red-300"}`}>
                  {c === "w" ? "HEROES" : "VILLAINS"}
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {TYPES.map((t) => {
                    const k = keyOf(c, t);
                    const active = k === currentKey;
                    const saved = mine?.drawings?.[k];
                    const draft = drafts[k] || (active && dirty);
                    return (
                      <button
                        key={t}
                        onClick={() => selectSlot(c, t)}
                        className={`relative rounded-lg border-2 p-1.5 text-center transition ${
                          active ? "border-pink-400 bg-pink-500/10" : "border-zinc-700 hover:border-zinc-500"
                        }`}
                        data-testid={`slot-${k}`}
                      >
                        <div className="aspect-square w-full">
                          {saved ? (
                            <PieceIcon piece={{ type: t, color: c }} className="w-full h-full" pieceStyle={{ drawnImages: { [t]: saved } }} />
                          ) : (
                            <PieceIcon piece={{ type: t, color: c }} className="w-full h-full" />
                          )}
                        </div>
                        <div className="text-[10px] mt-1 leading-tight truncate">{HERO_NAMES[t][c]}</div>
                        {saved && <span className="absolute top-1 left-1 w-2 h-2 rounded-full bg-green-400" title="Drawn" />}
                        {draft && <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-yellow-400" title="Unsaved changes" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              Green dot = drawn. Yellow dot = unsaved changes. Pieces you don't draw keep their normal art.
              Online, your opponent sees your drawings for the side you're playing.
            </p>
          </div>

          {/* Editor */}
          <div className="space-y-3 w-full lg:w-[400px]">
            <div className="text-center">
              <div className="font-black text-lg">{HERO_NAMES[ptype][side]}</div>
              <div className="text-xs text-muted-foreground">
                {side === "w" ? "Hero" : "Villain"} {PIECE_NAMES[ptype] || ptype}
              </div>
            </div>

            <div
              className={`relative mx-auto w-full max-w-[384px] aspect-square rounded-xl border-2 overflow-hidden ${
                side === "w" ? "border-blue-400/60" : "border-red-500/60"
              }`}
              style={{
                backgroundColor: "#18181b",
                backgroundImage:
                  "linear-gradient(45deg,#27272a 25%,transparent 25%),linear-gradient(-45deg,#27272a 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#27272a 75%),linear-gradient(-45deg,transparent 75%,#27272a 75%)",
                backgroundSize: "24px 24px",
                backgroundPosition: "0 0,0 12px,12px -12px,-12px 0",
              }}
            >
              <canvas
                ref={canvasRef}
                width={CANVAS_SIZE}
                height={CANVAS_SIZE}
                className={`absolute inset-0 w-full h-full ${tool === "fill" ? "cursor-cell" : "cursor-crosshair"}`}
                style={{ touchAction: "none" }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endStroke}
                onPointerCancel={endStroke}
                onPointerLeave={endStroke}
                data-testid="canvas-drawing"
              />
            </div>

            {/* Tools */}
            <div className="flex gap-2 justify-center">
              {([
                ["pen", Brush, "Pen"],
                ["eraser", Eraser, "Eraser"],
                ["fill", PaintBucket, "Fill"],
              ] as const).map(([id, Icon, label]) => (
                <Button
                  key={id}
                  size="sm"
                  variant={tool === id ? "default" : "outline"}
                  onClick={() => setTool(id)}
                  data-testid={`tool-${id}`}
                >
                  <Icon className="w-4 h-4 mr-1" /> {label}
                </Button>
              ))}
              <Button size="sm" variant="outline" onClick={undo} data-testid="button-undo-stroke">
                <Undo2 className="w-4 h-4" />
              </Button>
              <Button size="sm" variant="outline" onClick={clear} data-testid="button-clear">
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>

            {/* Colours */}
            <div className="flex flex-wrap gap-1.5 justify-center">
              {PALETTE.map((c) => (
                <button
                  key={c}
                  onClick={() => {
                    setColour(c);
                    if (tool === "eraser") setTool("pen");
                  }}
                  className={`w-7 h-7 rounded-full border-2 ${colour === c ? "border-pink-400 scale-110" : "border-zinc-600"}`}
                  style={{ backgroundColor: c }}
                  aria-label={`Colour ${c}`}
                  data-testid={`colour-${c.slice(1)}`}
                />
              ))}
              <label className="w-7 h-7 rounded-full border-2 border-zinc-600 overflow-hidden cursor-pointer relative" title="Pick any colour">
                <input
                  type="color"
                  value={colour}
                  onChange={(e) => setColour(e.target.value)}
                  className="absolute -inset-2 w-12 h-12 cursor-pointer"
                  data-testid="input-custom-colour"
                />
              </label>
            </div>

            {/* Sizes */}
            <div className="flex gap-2 justify-center items-center">
              <span className="text-xs text-muted-foreground">Size</span>
              {SIZES.map((s) => (
                <button
                  key={s}
                  onClick={() => setSize(s)}
                  className={`w-9 h-9 rounded-md border-2 flex items-center justify-center ${size === s ? "border-pink-400" : "border-zinc-700"}`}
                  data-testid={`size-${s}`}
                >
                  <span className="rounded-full bg-white" style={{ width: Math.max(3, s * 1.2), height: Math.max(3, s * 1.2) }} />
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button onClick={save} disabled={saveDrawing.isPending} className="bg-green-600 hover:bg-green-500" data-testid="button-save-drawing">
                <Save className="w-4 h-4 mr-1" /> {saveDrawing.isPending ? "Saving..." : "Save piece"}
              </Button>
              <Button variant="outline" onClick={startFromOriginal} data-testid="button-start-from-original">
                <ImageDown className="w-4 h-4 mr-1" /> Trace normal art
              </Button>
              <Button
                variant="outline"
                onClick={removeDrawing}
                disabled={!mine?.drawings?.[currentKey] || saveDrawing.isPending}
                className="col-span-2"
                data-testid="button-remove-drawing"
              >
                <RotateCcw className="w-4 h-4 mr-1" /> Use normal art for this piece
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Hidden copy of the normal art, used by "Trace normal art" */}
      <div ref={originalArtRef} aria-hidden className="fixed -left-[9999px] top-0 w-48 h-48 pointer-events-none">
        <PieceIcon piece={{ type: ptype, color: side }} className="w-full h-full" />
      </div>
    </div>
  );
}
