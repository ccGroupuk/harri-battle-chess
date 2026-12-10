import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { Swords, X } from "lucide-react";

// Runs on every page while you're logged in: keeps you "online" for friends,
// pops up challenges from friends, and takes you into the match when one is accepted.

interface Inbox {
  incoming: { id: string; from: string; expiresIn: number }[];
  replies: { id: string; to: string; status: "accepted" | "declined" | "expired"; gameId?: string; pid?: string }[];
  sales?: { buyer: string; pack: string; price: number }[];
}

const POLL_MS = 6000;

export function goToFriendMatch(setLocation: (to: string) => void, gameId: string, pid: string) {
  setLocation(`/online?game=${encodeURIComponent(gameId)}&pid=${encodeURIComponent(pid)}`);
}

export function FriendAlerts() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [challenges, setChallenges] = useState<Inbox["incoming"]>([]);
  const [busy, setBusy] = useState(false);
  const dismissed = useRef(new Set<string>());

  useEffect(() => {
    let stopped = false;
    const poll = async () => {
      try {
        const res = await fetch("/api/friends/inbox", { credentials: "include" });
        if (!res.ok) return;
        const data: Inbox = await res.json();
        if (stopped) return;
        setChallenges(data.incoming.filter((c) => !dismissed.current.has(c.id)));
        if (data.sales?.length) {
          for (const sale of data.sales) {
            toast({
              title: `🎉 ${sale.buyer} bought your pack "${sale.pack}"!`,
              description: sale.price > 0 ? `+${sale.price.toLocaleString()} XP for you` : "It was free, but they love your art!",
            });
          }
          queryClient.invalidateQueries({ queryKey: ["/api/user"] });
          queryClient.invalidateQueries({ queryKey: ["/api/packs/mine"] });
        }
        for (const r of data.replies) {
          if (r.status === "accepted" && r.gameId && r.pid) {
            toast({ title: `${r.to} accepted your challenge!`, description: "Starting the match..." });
            goToFriendMatch(setLocation, r.gameId, r.pid);
          } else if (r.status === "declined") {
            toast({ title: `${r.to} said no to your challenge` });
          } else if (r.status === "expired") {
            toast({ title: `${r.to} didn't answer your challenge` });
          }
        }
      } catch {}
    };
    poll();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") poll();
    }, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(t);
    };
  }, []);

  const respond = async (id: string, accept: boolean) => {
    setBusy(true);
    dismissed.current.add(id);
    setChallenges((cs) => cs.filter((c) => c.id !== id));
    try {
      const res = await fetch(`/api/challenges/${id}/${accept ? "accept" : "decline"}`, { method: "POST", credentials: "include" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: data.message || "That challenge has expired", variant: "destructive" });
      } else if (accept) {
        goToFriendMatch(setLocation, data.gameId, data.pid);
      }
    } finally {
      setBusy(false);
    }
  };

  const ch = challenges[0];
  if (!ch) return null;
  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[100] w-[min(92vw,420px)]" data-testid="popup-challenge">
      <div className="rounded-2xl border-2 border-yellow-400 bg-zinc-900/95 shadow-[0_0_40px_rgba(250,204,21,0.35)] p-4 backdrop-blur">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-yellow-400 to-orange-600 flex items-center justify-center shrink-0">
            <Swords className="w-7 h-7 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-black text-lg leading-tight">{ch.from} challenges you!</div>
            <div className="text-sm text-muted-foreground">Play an online match now?</div>
          </div>
          <button
            onClick={() => respond(ch.id, false)}
            className="text-muted-foreground hover:text-foreground"
            aria-label="Dismiss"
            data-testid="button-challenge-dismiss"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <Button onClick={() => respond(ch.id, true)} disabled={busy} className="bg-green-600 hover:bg-green-500 font-bold text-base py-5" data-testid="button-challenge-accept">
            Accept
          </Button>
          <Button onClick={() => respond(ch.id, false)} disabled={busy} variant="outline" className="font-bold text-base py-5" data-testid="button-challenge-decline">
            No thanks
          </Button>
        </div>
      </div>
    </div>
  );
}
