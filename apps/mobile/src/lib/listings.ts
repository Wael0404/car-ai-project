import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { getLang } from "@/i18n";
import { api, type EstimateInput, type ListingInput } from "./api";
import type { MarketFilters, MarketSort, MyListing, PhotoSlot } from "./types";

/**
 * Selling a car: the owner's listing (estimate, real photos, ad, publishing)
 * and "Voitures à vendre". Robi's work (estimate, ad) runs in the
 * background: the listing is polled while a step is in progress.
 */

const lang = () => (getLang() === "ar" ? "ar" : "fr") as "fr" | "ar";
const busy = (l: MyListing | null | undefined) => l?.estimateStatus === "PENDING" || l?.adStatus === "PENDING";

export function useListing(vehicleId: string) {
  return useQuery({
    queryKey: ["listing", vehicleId],
    queryFn: () => api.getListing(vehicleId),
    refetchInterval: (q) => (busy(q.state.data) ? 3000 : false),
  });
}

/** A change to the listing: the screen gets the new listing at once. */
function useListingAction<V>(vehicleId: string, fn: (v: V) => Promise<MyListing>, opts: { charges?: boolean } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (listing) => {
      qc.setQueryData(["listing", vehicleId], listing);
      void qc.invalidateQueries({ queryKey: ["market"] });
    },
    // Paid steps change the balance (also when refused for lack of tokens).
    onSettled: () => {
      if (opts.charges) void qc.invalidateQueries({ queryKey: ["credits"] });
    },
  });
}

export const useSaveListing = (vehicleId: string) => useListingAction(vehicleId, (input: ListingInput) => api.saveListing(vehicleId, input));

/** "Estimer le prix" (tokens, every click). */
export const useEstimate = (vehicleId: string) =>
  useListingAction(vehicleId, (input: Omit<EstimateInput, "lang">) => api.estimateListing(vehicleId, { ...input, lang: lang() }), { charges: true });

/** "Rédiger l'annonce avec Robi" (tokens, every click). */
export const useWriteAd = (vehicleId: string) => useListingAction(vehicleId, () => api.writeListingAd(vehicleId, lang()), { charges: true });

export const useUploadPhoto = (vehicleId: string) =>
  useListingAction(vehicleId, (input: { slot: PhotoSlot; image: string }) => api.uploadListingPhoto(vehicleId, { ...input, lang: lang() }));

export const useDeletePhoto = (vehicleId: string) => useListingAction(vehicleId, (photoId: string) => api.deleteListingPhoto(vehicleId, photoId));
export const usePublish = (vehicleId: string) => useListingAction(vehicleId, () => api.publishListing(vehicleId));
export const useUnpublish = (vehicleId: string) => useListingAction(vehicleId, () => api.unpublishListing(vehicleId));
export const useMarkSold = (vehicleId: string) => useListingAction(vehicleId, () => api.markListingSold(vehicleId));

export function useDeleteListing(vehicleId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.deleteListing(vehicleId),
    onSuccess: () => {
      qc.setQueryData(["listing", vehicleId], null);
      void qc.invalidateQueries({ queryKey: ["market"] });
    },
  });
}

export function useMarket(q: string, filters: MarketFilters, sort: MarketSort) {
  return useInfiniteQuery({
    queryKey: ["market", "list", q, filters, sort],
    queryFn: ({ pageParam }) => api.getMarket(pageParam, q, filters, sort),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: 30_000,
  });
}

/** How many cars match, while the buyer picks filters (the last number stays shown while counting). */
export const useMarketCount = (q: string, filters: MarketFilters) =>
  useQuery({ queryKey: ["market", "count", q, filters], queryFn: () => api.getMarketCount(q, filters), placeholderData: keepPreviousData, staleTime: 30_000 });

/** The makes and cities on sale right now. */
export const useMarketFacets = () => useQuery({ queryKey: ["market", "facets"], queryFn: api.getMarketFacets, staleTime: 60_000 });

export const useMarketListing = (id: string) => useQuery({ queryKey: ["market", "listing", id], queryFn: () => api.getMarketListing(id) });

/* ---------------------------------- Photos ---------------------------------- */

const MAX_SIDE = 1600;

export type PickResult = { base64: string } | { error: "permission" } | null;

/**
 * Takes a photo (camera) or picks one (gallery), then shrinks it to 1600 px
 * JPEG before sending: about 300 KB instead of several MB on 4G.
 * Null when the owner cancels.
 */
export async function pickCarPhoto(source: "camera" | "library"): Promise<PickResult> {
  const permission =
    source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return { error: "permission" };
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1 };
  const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];

  const context = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > MAX_SIDE) {
    context.resize(asset.width >= asset.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!saved.base64) return null;
  return { base64: saved.base64 };
}

/** Same rule as the server: 8 digits, mobile or fixed, with or without +216. */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/[\s.\-()/]/g, "");
  const m = digits.match(/^(?:\+216|00216|216)?([2-9]\d{7})$/);
  return m ? `+216${m[1]}` : null;
}

/** "+21622123456" -> "22 123 456". */
export const phoneDisplay = (phone: string) => {
  const d = phone.replace(/^\+216/, "");
  return `${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`;
};
