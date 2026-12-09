import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

// XP for finishing a game is worked out by the server:
// win 300, draw 150, loss 0. Each game pays out once.

export type XpClaim =
  | { kind: "game"; gameId: number }
  | { kind: "online"; gameId: string }
  | { kind: "three-player"; battleId: string; result: "win" | "draw" | "loss" };

interface ClaimResult {
  result: "win" | "draw" | "loss";
  amount: number;
  alreadyClaimed: boolean;
  xp: number;
}

function endpoint(c: XpClaim): { url: string; body?: unknown } {
  if (c.kind === "game") return { url: `/api/games/${c.gameId}/claim-xp` };
  if (c.kind === "online") return { url: "/api/online/claim-xp", body: { gameId: c.gameId } };
  return { url: "/api/three-player/claim-xp", body: { battleId: c.battleId, result: c.result } };
}

export function useClaimXp() {
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (c: XpClaim): Promise<ClaimResult> => {
      const { url, body } = endpoint(c);
      const res = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      if (!res.ok) {
        let msg = "Couldn't award XP";
        try {
          msg = (await res.json()).message || msg;
        } catch {}
        throw new Error(msg);
      }
      return res.json();
    },
    onSuccess: (r) => {
      const user = queryClient.getQueryData<any>(["/api/user"]);
      if (user) queryClient.setQueryData(["/api/user"], { ...user, xp: r.xp });
      queryClient.invalidateQueries({ queryKey: ["/api/leaderboard"] });
      if (r.amount > 0) {
        toast({
          title: `+${r.amount} XP!`,
          description: r.result === "win" ? "Victory reward" : "Draw reward",
        });
      } else if (r.alreadyClaimed) {
        toast({ title: "XP already collected for this game" });
      } else if (r.result === "loss") {
        toast({ title: "No XP this time", description: "Win for 300 XP, draw for 150." });
      }
    },
    onError: (e: Error) => toast({ title: "No XP awarded", description: e.message }),
  });
}

export function newBattleId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
