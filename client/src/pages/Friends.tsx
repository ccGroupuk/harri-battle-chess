import { useState } from "react";
import { Link } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { queryClient } from "@/lib/queryClient";
import { ArrowLeft, UserPlus, Users, Swords, Gift, Check, X, Star, Trophy, UserMinus } from "lucide-react";

interface FriendRow {
  id: number;
  name: string;
  xp: number;
  wins: number;
  losses: number;
  photoUrl?: string | null;
  online: boolean;
}
interface FriendsData {
  friends: FriendRow[];
  incoming: FriendRow[];
  outgoing: FriendRow[];
}

async function api<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: "include",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any).message || "Something went wrong");
  return data as T;
}

const refresh = () => queryClient.invalidateQueries({ queryKey: ["/api/friends"] });

function Avatar({ f }: { f: FriendRow }) {
  return (
    <div className="relative shrink-0">
      {f.photoUrl ? (
        <img src={f.photoUrl} alt="" className="w-12 h-12 rounded-full object-cover border-2 border-zinc-700" />
      ) : (
        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-600 to-red-600 flex items-center justify-center text-lg font-black border-2 border-zinc-700">
          {f.name.slice(0, 1).toUpperCase()}
        </div>
      )}
      <span
        className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full border-2 border-zinc-900 ${f.online ? "bg-green-400" : "bg-zinc-500"}`}
        title={f.online ? "Online now" : "Offline"}
      />
    </div>
  );
}

export default function Friends() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [username, setUsername] = useState("");
  const [giftFor, setGiftFor] = useState<number | null>(null);
  const [giftAmount, setGiftAmount] = useState("100");

  const { data, isLoading } = useQuery<FriendsData>({
    queryKey: ["/api/friends"],
    queryFn: () => api("GET", "/api/friends"),
    refetchInterval: 10_000,
  });
  const friends = data?.friends ?? [];
  const incoming = data?.incoming ?? [];
  const outgoing = data?.outgoing ?? [];

  const add = useMutation({
    mutationFn: () => api<{ status: string; name: string }>("POST", "/api/friends/request", { username }),
    onSuccess: (r) => {
      setUsername("");
      refresh();
      toast({
        title: r.status === "accepted" ? `You and ${r.name} are now friends!` : `Friend request sent to ${r.name}`,
        description: r.status === "accepted" ? undefined : "They'll appear in your list once they accept.",
      });
    },
    onError: (e: Error) => toast({ title: "Couldn't add", description: e.message, variant: "destructive" }),
  });

  const accept = useMutation({
    mutationFn: (f: FriendRow) => api("POST", `/api/friends/${f.id}/accept`),
    onSuccess: (_d, f) => {
      refresh();
      toast({ title: `You and ${f.name} are now friends!` });
    },
    onError: (e: Error) => toast({ title: "Couldn't accept", description: e.message, variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: (f: FriendRow) => api("DELETE", `/api/friends/${f.id}`),
    onSuccess: () => refresh(),
    onError: (e: Error) => toast({ title: "Couldn't remove", description: e.message, variant: "destructive" }),
  });

  const challenge = useMutation({
    mutationFn: (f: FriendRow) => api<{ to: string; online: boolean }>("POST", `/api/friends/${f.id}/challenge`),
    onSuccess: (r) =>
      toast({
        title: `Challenge sent to ${r.to}!`,
        description: r.online
          ? "Waiting for them to accept... you'll go straight to the match."
          : "They're not online right now. If they open the game in the next 90 seconds they'll see it.",
      }),
    onError: (e: Error) => toast({ title: "Couldn't challenge", description: e.message, variant: "destructive" }),
  });

  const gift = useMutation({
    mutationFn: (f: FriendRow) => api<{ xp: number; to: string; amount: number }>("POST", `/api/friends/${f.id}/gift-xp`, { amount: Number(giftAmount) }),
    onSuccess: (r) => {
      setGiftFor(null);
      refresh();
      if (user) queryClient.setQueryData(["/api/user"], { ...user, xp: r.xp });
      queryClient.invalidateQueries({ queryKey: ["/api/leaderboard"] });
      toast({ title: `You gave ${r.amount.toLocaleString()} XP to ${r.to}!`, description: `You have ${r.xp.toLocaleString()} XP left.` });
    },
    onError: (e: Error) => toast({ title: "Couldn't send gift", description: e.message, variant: "destructive" }),
  });

  return (
    <div className="min-h-screen bg-background text-foreground p-3 sm:p-6" data-testid="page-friends">
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-2">
          <Link href="/">
            <Button variant="ghost" size="sm" data-testid="button-back-to-base">
              <ArrowLeft className="w-4 h-4 mr-1" /> Back to Base
            </Button>
          </Link>
          <h1 className="text-xl sm:text-3xl font-black tracking-wider flex items-center gap-2">
            <Users className="w-7 h-7 text-sky-400" /> FRIENDS
          </h1>
          <div className="flex items-center gap-1 text-yellow-300 font-bold text-sm">
            <Star className="w-4 h-4" /> {(user?.xp ?? 0).toLocaleString()} XP
          </div>
        </div>

        {/* Add by username */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (username.trim()) add.mutate();
          }}
          className="rounded-2xl border-2 border-sky-500/40 bg-sky-500/5 p-4 space-y-2"
        >
          <label className="font-bold flex items-center gap-2" htmlFor="add-friend">
            <UserPlus className="w-5 h-5 text-sky-400" /> Add a friend by their username
          </label>
          <div className="flex gap-2">
            <Input
              id="add-friend"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Their Hero Name, e.g. harri10"
              autoComplete="off"
              className="text-base h-12"
              data-testid="input-friend-username"
            />
            <Button type="submit" disabled={!username.trim() || add.isPending} className="h-12 px-6 font-bold bg-sky-600 hover:bg-sky-500" data-testid="button-add-friend">
              Add
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">They'll get a friend request and need to accept it.</p>
        </form>

        {/* Requests for you */}
        {incoming.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-sm font-black tracking-[0.2em] text-yellow-300 uppercase">Friend requests ({incoming.length})</h2>
            {incoming.map((f) => (
              <div key={f.id} className="flex items-center gap-3 rounded-xl border-2 border-yellow-400/50 bg-zinc-900/70 p-3" data-testid={`request-${f.id}`}>
                <Avatar f={f} />
                <div className="flex-1 min-w-0">
                  <div className="font-bold truncate">{f.name}</div>
                  <div className="text-xs text-muted-foreground">wants to be your friend</div>
                </div>
                <Button size="sm" onClick={() => accept.mutate(f)} disabled={accept.isPending} className="bg-green-600 hover:bg-green-500" data-testid={`button-accept-${f.id}`}>
                  <Check className="w-4 h-4 mr-1" /> Accept
                </Button>
                <Button size="sm" variant="outline" onClick={() => remove.mutate(f)} disabled={remove.isPending} data-testid={`button-decline-${f.id}`}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </section>
        )}

        {/* Friends */}
        <section className="space-y-2">
          <h2 className="text-sm font-black tracking-[0.2em] text-muted-foreground uppercase">
            My friends {friends.length > 0 && `(${friends.filter((f) => f.online).length} online)`}
          </h2>
          {isLoading && <p className="text-muted-foreground">Loading...</p>}
          {!isLoading && friends.length === 0 && (
            <p className="text-muted-foreground text-center py-6 rounded-xl border border-dashed border-zinc-700">
              No friends yet. Add someone by their username above!
            </p>
          )}
          {[...friends]
            .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name))
            .map((f) => (
              <div key={f.id} className="rounded-xl border-2 border-zinc-700 bg-zinc-900/70 p-3 space-y-3" data-testid={`friend-${f.id}`}>
                <div className="flex items-center gap-3">
                  <Avatar f={f} />
                  <div className="flex-1 min-w-0">
                    <div className="font-black text-lg leading-tight truncate">{f.name}</div>
                    <div className="text-xs text-muted-foreground flex flex-wrap gap-x-3">
                      <span className={f.online ? "text-green-400 font-bold" : ""}>{f.online ? "Online now" : "Offline"}</span>
                      <span className="text-yellow-300 font-bold">{f.xp.toLocaleString()} XP</span>
                      <span className="flex items-center gap-1"><Trophy className="w-3 h-3" /> {f.wins} wins · {f.losses} losses</span>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
                  <Button onClick={() => challenge.mutate(f)} disabled={challenge.isPending} className="font-bold bg-gradient-to-r from-orange-500 to-red-600" data-testid={`button-challenge-${f.id}`}>
                    <Swords className="w-4 h-4 mr-1" /> Challenge
                  </Button>
                  <Button variant="outline" onClick={() => setGiftFor(giftFor === f.id ? null : f.id)} className="font-bold border-yellow-400/50 text-yellow-300" data-testid={`button-gift-${f.id}`}>
                    <Gift className="w-4 h-4 mr-1" /> Gift XP
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => remove.mutate(f)} title={`Remove ${f.name}`} className="text-muted-foreground hover:text-red-400" data-testid={`button-remove-${f.id}`}>
                    <UserMinus className="w-4 h-4" />
                  </Button>
                </div>
                {giftFor === f.id && (
                  <div className="rounded-lg bg-yellow-500/10 border border-yellow-500/40 p-3 space-y-2" data-testid={`gift-panel-${f.id}`}>
                    <div className="text-sm font-bold">Gift XP to {f.name}</div>
                    <div className="flex flex-wrap gap-2">
                      {[50, 100, 300, 1000].map((n) => (
                        <Button key={n} size="sm" variant={giftAmount === String(n) ? "default" : "outline"} onClick={() => setGiftAmount(String(n))}>
                          {n.toLocaleString()}
                        </Button>
                      ))}
                      <Input type="number" min={1} max={10000} value={giftAmount} onChange={(e) => setGiftAmount(e.target.value)} className="w-28" data-testid="input-gift-amount" />
                    </div>
                    <Button
                      onClick={() => gift.mutate(f)}
                      disabled={gift.isPending || !(Number(giftAmount) > 0)}
                      className="w-full bg-yellow-500 hover:bg-yellow-400 text-black font-bold"
                      data-testid="button-send-gift"
                    >
                      Send {Number(giftAmount || 0).toLocaleString()} XP
                    </Button>
                    <p className="text-xs text-muted-foreground">This comes out of your own XP. Up to 10,000 at a time.</p>
                  </div>
                )}
              </div>
            ))}
        </section>

        {/* Sent requests */}
        {outgoing.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-sm font-black tracking-[0.2em] text-muted-foreground uppercase">Waiting for them to accept</h2>
            {outgoing.map((f) => (
              <div key={f.id} className="flex items-center gap-3 rounded-xl border border-zinc-700 bg-zinc-900/50 p-3" data-testid={`outgoing-${f.id}`}>
                <div className="font-bold flex-1 truncate">{f.name}</div>
                <Button size="sm" variant="ghost" onClick={() => remove.mutate(f)} className="text-muted-foreground">
                  Cancel
                </Button>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
