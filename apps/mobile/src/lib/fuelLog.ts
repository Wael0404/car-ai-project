import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { t } from "@/i18n";
import { api, type CheckinInput } from "./api";
import { invalidateCar } from "./vehicles";

/** Check-ins and consumption of a car; refreshed while Robi looks up the normal consumption. */
export function useFuelLog(vehicleId: string | undefined) {
  return useQuery({
    queryKey: ["fuel-log", vehicleId],
    queryFn: () => api.getFuelLog(vehicleId!),
    enabled: !!vehicleId,
    refetchInterval: (q) => (q.state.data?.normPending ? 4000 : false),
  });
}

/** Which cars need this week's check-in (garage reminder). */
export function useCheckins() {
  return useQuery({ queryKey: ["checkins"], queryFn: api.getCheckins });
}

function useAfterCheckin(vehicleId: string) {
  const qc = useQueryClient();
  return (data: Awaited<ReturnType<typeof api.getFuelLog>>) => {
    qc.setQueryData(["fuel-log", vehicleId], data);
    void qc.invalidateQueries({ queryKey: ["checkins"] });
    // The mileage changed: maintenance due dates, history, the car itself.
    void qc.invalidateQueries({ queryKey: ["vehicles"], exact: true });
    void invalidateCar(qc, vehicleId);
  };
}

export function useAddCheckin(vehicleId: string) {
  const done = useAfterCheckin(vehicleId);
  return useMutation({ mutationFn: (input: CheckinInput) => api.addCheckin(vehicleId, input), onSuccess: done });
}

export function useDeleteCheckin(vehicleId: string) {
  const done = useAfterCheckin(vehicleId);
  return useMutation({ mutationFn: (entryId: string) => api.deleteCheckin(vehicleId, entryId), onSuccess: done });
}

const num = (n: number, max: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: max, minimumFractionDigits: max === 1 ? 1 : 0 });

/** 6.4 -> "6,4 L/100 km" / "6,4 ل/100 كم". */
export const l100 = (n: number) => t("fuel.unit.l100", { n: num(n, 1) });
/** 19.8 -> "19,8 L". */
export const liters = (n: number) => t("fuel.unit.liters", { n: num(n, 1) });

/** Typed number with a comma or a dot ("21,5" or "21.5"); null if not a number. */
export function parseDecimal(s: string): number | null {
  const v = Number(s.replace(/\s/g, "").replace(",", "."));
  return s.trim() !== "" && Number.isFinite(v) ? v : null;
}
