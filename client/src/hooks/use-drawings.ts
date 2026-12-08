import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";

export type DrawingColor = "w" | "b";
export type DrawnImages = Partial<Record<string, string>>;

export interface DrawingsData {
  enabled: boolean;
  drawings: Record<string, string>; // "w_king" -> data URL
}

const EMPTY: DrawingsData = { enabled: false, drawings: {} };

async function jsonOrThrow(res: Response) {
  if (!res.ok) {
    let msg = "Request failed";
    try {
      msg = (await res.json()).message || msg;
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export function useMyDrawings() {
  const { user } = useAuth();
  return useQuery<DrawingsData>({
    queryKey: ["/api/drawings/me"],
    queryFn: async () => jsonOrThrow(await fetch("/api/drawings/me", { credentials: "include" })),
    enabled: !!user,
    staleTime: 60_000,
  });
}

export function usePlayerDrawings(name?: string | null) {
  return useQuery<DrawingsData>({
    queryKey: ["/api/drawings/player", name],
    queryFn: async () =>
      jsonOrThrow(await fetch(`/api/drawings/player/${encodeURIComponent(name!)}`, { credentials: "include" })),
    enabled: !!name,
    staleTime: 60_000,
  });
}

export function useSavePieceDrawing() {
  return useMutation({
    mutationFn: async (body: { color: DrawingColor; type: string; image: string | null }) =>
      jsonOrThrow(
        await fetch("/api/drawings/piece", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(body),
        }),
      ) as Promise<DrawingsData>,
    onSuccess: (data) => queryClient.setQueryData(["/api/drawings/me"], data),
  });
}

export function useSetDrawingsEnabled() {
  return useMutation({
    mutationFn: async (enabled: boolean) =>
      jsonOrThrow(
        await fetch("/api/drawings/enabled", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ enabled }),
        }),
      ) as Promise<DrawingsData>,
    onSuccess: (data) => queryClient.setQueryData(["/api/drawings/me"], data),
  });
}

// The drawings for one side ("w" = Heroes, "b" = Villains), keyed by piece type.
// Returns undefined when drawings are switched off or none exist.
export function imagesForSide(data: DrawingsData | undefined, color: DrawingColor): DrawnImages | undefined {
  const d = data ?? EMPTY;
  if (!d.enabled) return undefined;
  const out: DrawnImages = {};
  let any = false;
  for (const [key, url] of Object.entries(d.drawings)) {
    const [c, type] = key.split("_");
    if (c === color && url) {
      out[type] = url;
      any = true;
    }
  }
  return any ? out : undefined;
}

// Adds drawn images to a board theme without disturbing shop styles for pieces
// that have no drawing.
export function withDrawings<T extends { heroPieceStyle?: any; villainPieceStyle?: any }>(
  theme: T | undefined,
  defaults: T,
  white: DrawnImages | undefined,
  black: DrawnImages | undefined,
): T | undefined {
  if (!white && !black) return theme;
  const base: any = theme ? { ...theme } : { ...defaults };
  if (white) base.heroPieceStyle = { ...(base.heroPieceStyle || {}), drawnImages: white };
  if (black) base.villainPieceStyle = { ...(base.villainPieceStyle || {}), drawnImages: black };
  return base;
}
