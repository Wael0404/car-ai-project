import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { LeadKind, PartnerApplication, PartnerStatus } from "./types";

/** Partner garages ("garages conventionnés RobiCar") and the admin pages. */

export function usePartners(coords: { lat: number; lon: number } | null) {
  return useQuery({
    queryKey: ["partners", coords?.lat.toFixed(2), coords?.lon.toFixed(2)],
    queryFn: () => api.getPartners(coords),
    staleTime: 10 * 60_000,
  });
}

export function usePartner(id: string) {
  return useQuery({ queryKey: ["partner", id], queryFn: () => api.getPartner(id), staleTime: 10 * 60_000 });
}

/** Counts a contact for the garage; never in the owner's way (a failure is ignored). */
export function recordLead(id: string, kind: LeadKind) {
  void api.partnerLead(id, kind).catch(() => {});
}

export function useMyApplications() {
  return useQuery({ queryKey: ["partners", "mine"], queryFn: () => api.myPartnerApplications() });
}

export function useApplyPartner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PartnerApplication) => api.applyPartner(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["partners", "mine"] }),
  });
}

/** Whether this account sees the admin pages (false while unknown or on error). */
export function useIsAdmin() {
  const q = useQuery({ queryKey: ["admin", "me"], queryFn: () => api.adminMe(), staleTime: 60 * 60_000 });
  return q.data?.isAdmin === true;
}

export function useAdminStats(days: number) {
  return useQuery({ queryKey: ["admin", "stats", days], queryFn: () => api.adminStats(days) });
}

export function useAdminPartners(status: PartnerStatus) {
  return useQuery({ queryKey: ["admin", "partners", status], queryFn: () => api.adminPartners(status) });
}

export function useUpdatePartner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: PartnerStatus }) => api.adminUpdatePartner(id, { status }),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ["admin"] }), qc.invalidateQueries({ queryKey: ["partners"] })]),
  });
}
