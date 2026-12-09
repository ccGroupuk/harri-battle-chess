import { useState } from "react";
import { Link } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PieceIcon } from "@/components/PieceIcon";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { useMyDrawings } from "@/hooks/use-drawings";
import { ArrowLeft, Store, Upload, Check, X, Trash2, Sparkles, Palette, Coins } from "lucide-react";

const TYPES = ["king", "queen", "rook", "bishop", "knight", "pawn", "copycat"] as const;

interface Pack {
  id: number;
  side: "w" | "b";
  name: string;
  price: number;
  images: Record<string, string>;
  status: "pending" | "approved" | "rejected" | "removed";
  sales: number;
  createdAt: string;
  creatorId: number;
  creatorName: string;
  owned: boolean;
}

async function api<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: "include",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let msg = "Something went wrong";
    try {
      msg = (await res.json()).message || msg;
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}

function refreshMarket() {
  for (const k of ["/api/packs", "/api/packs/mine", "/api/packs/owned", "/api/packs/admin/queue"]) {
    queryClient.invalidateQueries({ queryKey: [k] });
  }
}

function PackPreview({ pack }: { pack: Pick<Pack, "side" | "images"> }) {
  return (
    <div className="grid grid-cols-7 gap-1">
      {TYPES.map((t) => (
        <div key={t} className="aspect-square">
          <PieceIcon
            piece={{ type: t, color: pack.side }}
            className="w-full h-full"
            desaturated={!pack.images[t]}
            pieceStyle={pack.images[t] ? { drawnImages: { [t]: pack.images[t] } } : undefined}
          />
        </div>
      ))}
    </div>
  );
}

function SideLabel({ side }: { side: "w" | "b" }) {
  return side === "w" ? (
    <span className="text-xs font-bold text-blue-300">HEROES</span>
  ) : (
    <span className="text-xs font-bold text-red-300">VILLAINS</span>
  );
}

const STATUS_TEXT: Record<Pack["status"], string> = {
  pending: "Waiting for approval",
  approved: "In the market",
  rejected: "Not approved",
  removed: "Removed",
};

export default function ArtistMarket() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: myDrawings } = useMyDrawings();

  const { data: me } = useQuery<{ isAdmin: boolean }>({
    queryKey: ["/api/packs/me"],
    queryFn: () => api("GET", "/api/packs/me"),
  });
  const { data: packs = [], isLoading } = useQuery<Pack[]>({
    queryKey: ["/api/packs"],
    queryFn: () => api("GET", "/api/packs"),
  });
  const { data: mine = [] } = useQuery<Pack[]>({
    queryKey: ["/api/packs/mine"],
    queryFn: () => api("GET", "/api/packs/mine"),
  });
  const { data: owned = [] } = useQuery<Pack[]>({
    queryKey: ["/api/packs/owned"],
    queryFn: () => api("GET", "/api/packs/owned"),
  });
  const { data: queue = [] } = useQuery<Pack[]>({
    queryKey: ["/api/packs/admin/queue"],
    queryFn: () => api("GET", "/api/packs/admin/queue"),
    enabled: !!me?.isAdmin,
  });

  const buy = useMutation({
    mutationFn: (p: Pack) => api<{ xp: number }>("POST", `/api/packs/${p.id}/buy`),
    onSuccess: (res, p) => {
      if (user) queryClient.setQueryData(["/api/user"], { ...user, xp: res.xp });
      queryClient.invalidateQueries({ queryKey: ["/api/leaderboard"] });
      refreshMarket();
      toast({ title: `You bought "${p.name}"!`, description: "Press 'Use pack' to put it on your pieces." });
    },
    onError: (e: Error) => toast({ title: "Couldn't buy", description: e.message, variant: "destructive" }),
  });

  const use = useMutation({
    mutationFn: (p: Pack) => api("POST", `/api/packs/${p.id}/use`),
    onSuccess: (data, p) => {
      queryClient.setQueryData(["/api/drawings/me"], data);
      toast({
        title: `"${p.name}" is on your ${p.side === "w" ? "Heroes" : "Villains"}!`,
        description: "It replaced your own drawings for that side.",
      });
    },
    onError: (e: Error) => toast({ title: "Couldn't use pack", description: e.message, variant: "destructive" }),
  });

  const unpublish = useMutation({
    mutationFn: (p: Pack) => api("DELETE", `/api/packs/${p.id}`),
    onSuccess: () => {
      refreshMarket();
      toast({ title: "Pack taken off the market" });
    },
    onError: (e: Error) => toast({ title: "Couldn't unpublish", description: e.message, variant: "destructive" }),
  });

  const review = useMutation({
    mutationFn: ({ p, status }: { p: Pack; status: "approved" | "rejected" | "removed" }) =>
      api("POST", `/api/packs/${p.id}/review`, { status }),
    onSuccess: (_d, { p, status }) => {
      refreshMarket();
      toast({ title: `"${p.name}" ${status}` });
    },
    onError: (e: Error) => toast({ title: "Couldn't update", description: e.message, variant: "destructive" }),
  });

  // Publish form
  const [side, setSide] = useState<"w" | "b">("w");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("250");
  const drawnForSide = Object.keys(myDrawings?.drawings ?? {}).filter((k) => k.startsWith(`${side}_`));
  const previewImages: Record<string, string> = {};
  for (const k of drawnForSide) previewImages[k.split("_")[1]] = myDrawings!.drawings[k];

  const publish = useMutation({
    mutationFn: () => api<{ status: string }>("POST", "/api/packs", { side, name, price: Number(price) }),
    onSuccess: (res) => {
      refreshMarket();
      setName("");
      toast({
        title: res.status === "approved" ? "Published!" : "Sent for approval",
        description: res.status === "approved" ? "It's in the market now." : "The owner will check it before it goes in the market.",
      });
    },
    onError: (e: Error) => toast({ title: "Couldn't publish", description: e.message, variant: "destructive" }),
  });

  const myXp = user?.xp ?? 0;

  return (
    <div className="min-h-screen bg-background text-foreground p-3 sm:p-6" data-testid="page-artist-market">
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Link href="/">
            <Button variant="ghost" size="sm" data-testid="button-back-to-base">
              <ArrowLeft className="w-4 h-4 mr-1" /> Back to Base
            </Button>
          </Link>
          <h1 className="text-xl sm:text-3xl font-black tracking-wider flex items-center gap-2">
            <Store className="w-6 h-6 text-emerald-400" /> ARTIST MARKET
          </h1>
          <div className="flex items-center gap-1 text-yellow-300 font-bold text-sm" data-testid="text-my-xp">
            <Coins className="w-4 h-4" /> {myXp.toLocaleString()} XP
          </div>
        </div>

        <Tabs defaultValue="browse">
          <TabsList className="w-full">
            <TabsTrigger value="browse" className="flex-1" data-testid="tab-browse">Browse</TabsTrigger>
            <TabsTrigger value="mine" className="flex-1" data-testid="tab-mine">My Packs</TabsTrigger>
            {me?.isAdmin && (
              <TabsTrigger value="admin" className="flex-1" data-testid="tab-admin">
                Approve {queue.length > 0 && <span className="ml-1 rounded-full bg-red-500 px-1.5 text-[10px]">{queue.length}</span>}
              </TabsTrigger>
            )}
          </TabsList>

          {/* Browse */}
          <TabsContent value="browse" className="space-y-3">
            {isLoading && <p className="text-muted-foreground">Loading...</p>}
            {!isLoading && packs.length === 0 && (
              <p className="text-muted-foreground text-center py-8">
                No packs yet. Draw your pieces in the Piece Studio, then publish them in "My Packs"!
              </p>
            )}
            <div className="grid sm:grid-cols-2 gap-3">
              {packs.map((p) => (
                <div key={p.id} className="rounded-xl border border-zinc-700 bg-zinc-900/60 p-3 space-y-2" data-testid={`pack-${p.id}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-black">{p.name}</div>
                      <div className="text-xs text-muted-foreground">
                        by {p.creatorName} · <SideLabel side={p.side} /> · {p.sales} sold
                      </div>
                    </div>
                    <div className="text-yellow-300 font-bold whitespace-nowrap">{p.price === 0 ? "FREE" : `${p.price.toLocaleString()} XP`}</div>
                  </div>
                  <PackPreview pack={p} />
                  {p.owned ? (
                    <Button className="w-full" variant="outline" onClick={() => use.mutate(p)} disabled={use.isPending} data-testid={`button-use-${p.id}`}>
                      <Sparkles className="w-4 h-4 mr-1" /> Use pack
                    </Button>
                  ) : (
                    <Button
                      className="w-full bg-emerald-600 hover:bg-emerald-500"
                      onClick={() => buy.mutate(p)}
                      disabled={buy.isPending || myXp < p.price}
                      data-testid={`button-buy-${p.id}`}
                    >
                      {myXp < p.price ? "Not enough XP" : `Buy for ${p.price === 0 ? "free" : `${p.price.toLocaleString()} XP`}`}
                    </Button>
                  )}
                  {me?.isAdmin && (
                    <Button size="sm" variant="ghost" className="w-full text-red-400" onClick={() => review.mutate({ p, status: "removed" })} data-testid={`button-admin-remove-${p.id}`}>
                      <Trash2 className="w-3 h-3 mr-1" /> Remove from market (admin)
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </TabsContent>

          {/* My packs */}
          <TabsContent value="mine" className="space-y-5">
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-4 space-y-3">
              <div className="font-bold flex items-center gap-2"><Upload className="w-4 h-4" /> Publish a pack</div>
              <div className="flex gap-2">
                {(["w", "b"] as const).map((s) => (
                  <Button key={s} size="sm" variant={side === s ? "default" : "outline"} onClick={() => setSide(s)} data-testid={`button-publish-side-${s}`}>
                    {s === "w" ? "My Heroes" : "My Villains"}
                  </Button>
                ))}
              </div>
              <PackPreview pack={{ side, images: previewImages }} />
              <p className="text-xs text-muted-foreground">
                {drawnForSide.length} of 7 drawn. Grey pieces aren't drawn and will show normal art.{" "}
                <Link href="/piece-studio" className="underline text-pink-300"><Palette className="inline w-3 h-3" /> Open Piece Studio</Link>
              </p>
              <div className="grid sm:grid-cols-[1fr_140px_auto] gap-2">
                <Input placeholder="Pack name, e.g. Lava Heroes" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} data-testid="input-pack-name" />
                <Input type="number" min={0} max={100000} value={price} onChange={(e) => setPrice(e.target.value)} data-testid="input-pack-price" />
                <Button
                  onClick={() => publish.mutate()}
                  disabled={publish.isPending || !name.trim() || drawnForSide.length === 0}
                  className="bg-emerald-600 hover:bg-emerald-500"
                  data-testid="button-publish"
                >
                  Publish
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Price is in XP (0 = free, max 100,000). You get the XP every time someone buys it. Packs are checked by the owner before they appear in the market.
                The pack is a copy of your drawings right now; later changes in the Studio won't change it.
              </p>
            </div>

            <div className="space-y-2">
              <div className="font-bold">Packs I've published</div>
              {mine.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
              {mine.map((p) => (
                <div key={p.id} className="rounded-xl border border-zinc-700 bg-zinc-900/60 p-3 space-y-2" data-testid={`my-pack-${p.id}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-bold">{p.name}</span> <SideLabel side={p.side} />
                      <div className="text-xs text-muted-foreground">
                        {p.price.toLocaleString()} XP · {p.sales} sold · earned {(p.price * p.sales).toLocaleString()} XP
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        p.status === "approved" ? "text-emerald-400" : p.status === "pending" ? "text-yellow-300" : "text-red-400"
                      }`}
                    >
                      {STATUS_TEXT[p.status]}
                    </span>
                  </div>
                  <PackPreview pack={p} />
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => use.mutate(p)} disabled={use.isPending}>
                      <Sparkles className="w-4 h-4 mr-1" /> Use pack
                    </Button>
                    <Button size="sm" variant="ghost" className="text-red-400" onClick={() => unpublish.mutate(p)} disabled={unpublish.isPending} data-testid={`button-unpublish-${p.id}`}>
                      <Trash2 className="w-4 h-4 mr-1" /> {p.status === "rejected" ? "Delete" : "Unpublish"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="font-bold">Packs I've bought</div>
              {owned.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
              {owned.map((p) => (
                <div key={p.id} className="rounded-xl border border-zinc-700 bg-zinc-900/60 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold">{p.name}</span> <span className="text-xs text-muted-foreground">by {p.creatorName}</span> <SideLabel side={p.side} />
                    </div>
                    <Button size="sm" variant="outline" onClick={() => use.mutate(p)} disabled={use.isPending}>
                      <Sparkles className="w-4 h-4 mr-1" /> Use pack
                    </Button>
                  </div>
                  <PackPreview pack={p} />
                </div>
              ))}
            </div>
          </TabsContent>

          {/* Admin approval */}
          {me?.isAdmin && (
            <TabsContent value="admin" className="space-y-3">
              {queue.length === 0 && <p className="text-muted-foreground text-center py-8">Nothing waiting for approval.</p>}
              {queue.map((p) => (
                <div key={p.id} className="rounded-xl border border-yellow-500/40 bg-zinc-900/60 p-3 space-y-2" data-testid={`queue-pack-${p.id}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-black">{p.name}</span> <SideLabel side={p.side} />
                      <div className="text-xs text-muted-foreground">
                        by {p.creatorName} · {p.price.toLocaleString()} XP · sent {new Date(p.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <PackPreview pack={p} />
                  <div className="grid grid-cols-2 gap-2">
                    <Button className="bg-emerald-600 hover:bg-emerald-500" onClick={() => review.mutate({ p, status: "approved" })} disabled={review.isPending} data-testid={`button-approve-${p.id}`}>
                      <Check className="w-4 h-4 mr-1" /> Approve
                    </Button>
                    <Button variant="outline" className="text-red-400 border-red-500/50" onClick={() => review.mutate({ p, status: "rejected" })} disabled={review.isPending} data-testid={`button-reject-${p.id}`}>
                      <X className="w-4 h-4 mr-1" /> Reject
                    </Button>
                  </div>
                </div>
              ))}
            </TabsContent>
          )}
        </Tabs>
      </div>
    </div>
  );
}
