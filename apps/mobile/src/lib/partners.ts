import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { LeadKind, PartnerApplication } from "./types";

/** Partner garages ("garages conventionnés RobiCar"); they are approved on the admin website. */

export function usePartners(coords: { lat: number; lon: number } | null) {
  return useQuery({
    queryKey: ["partners", coords?.lat.toFixed(2), coords?.lon.toFixed(2)],
    queryFn: () => api.getPartners(coords),
    // A garage the admin just accepted must show at once: asked again each time the list opens.
    refetchOnMount: "always",
  });
}

export function usePartner(id: string) {
  return useQuery({ queryKey: ["partner", id], queryFn: () => api.getPartner(id), refetchOnMount: "always" });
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
