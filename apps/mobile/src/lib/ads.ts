import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform, TurboModuleRegistry } from "react-native";

/**
 * Rewarded video ads (AdMob), watched to earn tokens.
 *
 * The ad SDK is native: it is in the installed app (EAS build) but not in
 * Expo Go, so it is loaded only when present. The app never grants a token
 * itself: Google calls our server after the video is watched to the end
 * (server-side verification, signed by Google) and the server credits the
 * account named in `userId`.
 */

/**
 * True only when the native ad SDK is really in this app (installed EAS
 * build). Checked on the native module itself: Expo Go is not always
 * reported as "storeClient", and requiring the library without its native
 * part is a fatal error, even inside a try/catch.
 */
export const nativeAdsAvailable =
  Platform.OS !== "web" &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient &&
  TurboModuleRegistry.get("RNGoogleMobileAdsModule") != null;

/** Google's sample rewarded units: always show a test video, never pay. */
const TEST_UNIT = Platform.OS === "ios" ? "ca-app-pub-3940256099942544/1712485313" : "ca-app-pub-3940256099942544/5224354917";
const configured = Platform.OS === "ios" ? process.env.EXPO_PUBLIC_ADMOB_REWARDED_IOS : process.env.EXPO_PUBLIC_ADMOB_REWARDED_ANDROID;
/**
 * Development builds always use the test unit: watching your own real ads
 * can get the AdMob account suspended.
 */
const UNIT_ID = !__DEV__ && configured ? configured : TEST_UNIT;
/** Test videos are not reported to our server by Google: the development server grants them. */
export const usingTestAds = UNIT_ID === TEST_UNIT;

export type AdOutcome = "earned" | "dismissed" | "unavailable";

type AdsSdk = typeof import("react-native-google-mobile-ads");
let sdk: Promise<AdsSdk> | null = null;

const withTimeout = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);

function loadSdk(): Promise<AdsSdk> {
  sdk ??= (async () => {
    // Loaded on demand, not imported at the top: loading it without its native
    // part (Expo Go) is fatal, and it is not downloaded until a video is asked for.
    const ads: AdsSdk = await import("react-native-google-mobile-ads");
    // Consent form where the law asks for one (EU, UK...); nothing is shown elsewhere.
    await withTimeout(ads.AdsConsent.gatherConsent(), 8000).catch(() => {});
    await ads.default().initialize();
    return ads;
  })().catch((err: unknown) => {
    sdk = null; // try again next time
    throw err;
  });
  return sdk;
}

/** A video that does not load in this time is given up ("no video right now"). */
const LOAD_TIMEOUT_MS = 20_000;

/**
 * Loads and shows one rewarded video. "earned" means it was watched to the
 * end; the token itself arrives from the server a few seconds later.
 */
export async function showRewardedAd(userId: string): Promise<AdOutcome> {
  if (!nativeAdsAvailable) return "unavailable";
  let ads: AdsSdk;
  try {
    ads = await loadSdk();
  } catch {
    return "unavailable";
  }
  const { AdEventType, RewardedAd, RewardedAdEventType } = ads;

  return new Promise<AdOutcome>((resolve) => {
    // userId goes to Google and comes back, signed, in the callback to our server.
    const ad = RewardedAd.createForAdRequest(UNIT_ID, { serverSideVerificationOptions: { userId } });
    let earned = false;
    let shown = false;
    let finished = false;
    const finish = (outcome: AdOutcome) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try {
        ad.destroy();
      } catch {
        // already released
      }
      resolve(outcome);
    };
    const timer = setTimeout(() => {
      if (!shown) finish("unavailable");
    }, LOAD_TIMEOUT_MS);

    ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
      shown = true;
      ad.show().catch(() => finish("unavailable"));
    });
    ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
      earned = true;
    });
    ad.addAdEventListener(AdEventType.CLOSED, () => finish(earned ? "earned" : "dismissed"));
    ad.addAdEventListener(AdEventType.ERROR, () => finish(earned ? "earned" : "unavailable"));
    try {
      ad.load();
    } catch {
      finish("unavailable");
    }
  });
}
