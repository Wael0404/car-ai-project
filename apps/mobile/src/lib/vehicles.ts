import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, type DoneInput } from "./api";
import type { LockedPrices, Maintenance, OilLog, OwnerHints, PartPrices, Vehicle } from "./types";

const POLL_MS = 4000;

/** Re-fetch every few seconds while the AI agent is still researching. */
const pollWhilePending = (vehicles: Vehicle[] | Vehicle | undefined) => {
  const list = Array.isArray(vehicles) ? vehicles : vehicles ? [vehicles] : [];
  const busy = (v: Vehicle) =>
    v.status === "PENDING" || (v.model3d?.kind === "procedural" && v.model3d.searching === true);
  return list.some(busy) ? POLL_MS : false;
};

export function useVehicles() {
  return useQuery({
    queryKey: ["vehicles"],
    queryFn: api.listVehicles,
    refetchInterval: (q) => pollWhilePending(q.state.data),
  });
}

export function useVehicle(id: string) {
  return useQuery({
    queryKey: ["vehicles", id],
    queryFn: () => api.getVehicle(id),
    refetchInterval: (q) => pollWhilePending(q.state.data),
  });
}

export function useAddVehicle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.addVehicle,
    // The analysis cost a token (or was refused for lack of tokens).
    onSettled: () => qc.invalidateQueries({ queryKey: ["credits"] }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["vehicles"] }),
  });
}

export function useUpdateVehicle(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { nickname?: string; color?: string; mileageKm?: number }) => api.updateVehicle(id, input),
    onSuccess: (vehicle) => {
      qc.setQueryData(["vehicles", id], vehicle);
      void qc.invalidateQueries({ queryKey: ["vehicles"], exact: true });
      void invalidateCar(qc, id);
    },
  });
}

export function useResearchAgain(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (hints: OwnerHints) => api.researchAgain(id, hints),
    onSettled: () => qc.invalidateQueries({ queryKey: ["credits"] }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["vehicles"] }),
  });
}

/** "Essence ou diesel ?": plan, prices and parts then follow this fuel. */
export function useSetFuel(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fuel: string) => api.setFuel(id, fuel),
    onSettled: () => qc.invalidateQueries({ queryKey: ["credits"] }),
    onSuccess: (vehicle) => {
      qc.setQueryData(["vehicles", id], vehicle);
      void qc.invalidateQueries({ queryKey: ["vehicles"], exact: true });
      void qc.invalidateQueries({ queryKey: ["prices", id] });
      void invalidateCar(qc, id);
    },
  });
}

export function useDeleteVehicle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteVehicle,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["vehicles"] }),
  });
}

/** Maintenance plan of a car; polls while the agent is still building it. */
export function useMaintenance(id: string, enabled: boolean) {
  return useQuery({
    queryKey: ["maintenance", id],
    queryFn: () => api.getMaintenance(id),
    enabled,
    refetchInterval: (q) => ((q.state.data as Maintenance | undefined)?.status === "PENDING" ? POLL_MS : false),
  });
}

export function useMarkMaintenanceDone(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, ...input }: { itemId: string } & DoneInput) => api.markMaintenanceDone(id, itemId, input),
    onSuccess: () => invalidateCar(qc, id),
  });
}

/** Shop prices for one maintenance item; polls while the agent is searching. */
/** Photos/references normally arrive in a few seconds; never poll for them longer than this. */
const ENRICH_POLL_LIMIT_MS = 90_000;

export function usePartPrices(vehicleId: string, itemId: string, unlockId: string | null) {
  const [openedAt] = useState(() => Date.now());
  const enrichTimedOut = () => Date.now() - openedAt > ENRICH_POLL_LIMIT_MS;
  return useQuery({
    queryKey: ["prices", vehicleId, itemId, unlockId],
    queryFn: () => api.getPartPrices(vehicleId, itemId, unlockId),
    // Poll while the agent searches, and while photos/references are being added.
    refetchInterval: (q) => {
      const p = q.state.data as PartPrices | LockedPrices | undefined;
      if (!p || p.status === "LOCKED") return false;
      if (p.status === "PENDING") return POLL_MS;
      return p.enriching && !enrichTimedOut() ? 2500 : false;
    },
    // Past the limit, stop showing placeholders as "loading".
    select: (p) => (p.status !== "LOCKED" && p.enriching && enrichTimedOut() ? { ...p, enriching: false } : p),
  });
}

/**
 * "Voir les prix" (tokens, every click). The screen then reads the prices
 * with this click's id; leaving the screen and coming back is a new click.
 */
export function useUnlockPrices(vehicleId: string, itemId: string, onUnlocked: (unlockId: string | null) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.unlockPrices(vehicleId, itemId),
    onSuccess: ({ unlockId, ...prices }) => {
      qc.setQueryData(["prices", vehicleId, itemId, unlockId], prices);
      onUnlocked(unlockId);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["credits"] }),
  });
}

export function useGarages(coords: { lat: number; lon: number } | null) {
  return useQuery({
    queryKey: ["garages", coords?.lat.toFixed(2), coords?.lon.toFixed(2)],
    queryFn: () => api.getGarages(coords!.lat, coords!.lon),
    enabled: coords !== null,
    staleTime: 3600_000,
  });
}

/** Everything derived from a car's history must refresh after a change. */
export function invalidateCar(qc: ReturnType<typeof useQueryClient>, id: string) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ["maintenance", id] }),
    qc.invalidateQueries({ queryKey: ["history", id] }),
    qc.invalidateQueries({ queryKey: ["report", id] }),
    qc.invalidateQueries({ queryKey: ["oil-log", id] }),
    qc.invalidateQueries({ queryKey: ["vehicles", id] }),
  ]);
}

/** Makes and models for the drop-down lists (changes rarely). */
export function useCarCatalog() {
  return useQuery({ queryKey: ["catalog"], queryFn: api.getCatalog, staleTime: 60 * 60 * 1000, gcTime: 24 * 60 * 60 * 1000 });
}

/** Oil-change logbook; polls while the maintenance plan is still being built. */
export function useOilLog(id: string) {
  return useQuery({
    queryKey: ["oil-log", id],
    queryFn: () => api.getOilLog(id),
    refetchInterval: (q) => ((q.state.data as OilLog | undefined)?.status === "PENDING" ? POLL_MS : false),
  });
}

export function useHistory(id: string) {
  return useQuery({ queryKey: ["history", id], queryFn: () => api.getHistory(id) });
}

export function useReport(id: string) {
  return useQuery({ queryKey: ["report", id], queryFn: () => api.getReport(id) });
}

export function useUndoMaintenance(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (recordId: string) => api.undoMaintenance(id, recordId),
    onSuccess: () => invalidateCar(qc, id),
  });
}
