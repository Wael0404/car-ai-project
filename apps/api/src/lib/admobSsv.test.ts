import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifySsv } from "./admobSsv.js";

// A key pair standing in for Google's: we sign callbacks the way Google does.
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const keys = async () => new Map([["3335741209", publicKey]]);

function callback(params: string, keyId = "3335741209") {
  const sig = sign("sha256", Buffer.from(params, "utf8"), { key: privateKey, dsaEncoding: "der" })
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${params}&signature=${sig}&key_id=${keyId}`;
}

const PARAMS =
  "ad_network=5450213213286189855&ad_unit=1234567890&reward_amount=1&reward_item=jeton&timestamp=1796207832103&transaction_id=123456789abcdef&user_id=7f0c2b5e-1a2b-4c3d-8e9f-0123456789ab";

describe("verifySsv", () => {
  it("accepts a callback signed with Google's key and reads the reward", async () => {
    const reward = await verifySsv(callback(PARAMS), keys);
    expect(reward).toEqual({
      userId: "7f0c2b5e-1a2b-4c3d-8e9f-0123456789ab",
      transactionId: "123456789abcdef",
      adUnit: "1234567890",
      rewardAmount: 1,
      customData: null,
    });
  });

  it("rejects a callback whose content was changed after signing", async () => {
    const forged = callback(PARAMS).replace("user_id=7f0c2b5e", "user_id=00000000");
    expect(await verifySsv(forged, keys)).toBeNull();
    const moreReward = callback(PARAMS).replace("reward_amount=1", "reward_amount=9");
    expect(await verifySsv(moreReward, keys)).toBeNull();
  });

  it("rejects unknown keys, missing signatures and garbage", async () => {
    expect(await verifySsv(callback(PARAMS, "999"), keys)).toBeNull();
    expect(await verifySsv(PARAMS, keys)).toBeNull();
    expect(await verifySsv(`${PARAMS}&signature=abc&key_id=3335741209`, keys)).toBeNull();
    expect(await verifySsv("", keys)).toBeNull();
  });

  it("accepts AdMob's verification call (valid signature, no user) with an empty user", async () => {
    const noUser = "ad_network=1&ad_unit=2&reward_amount=1&reward_item=jeton&timestamp=1&transaction_id=abc";
    expect((await verifySsv(callback(noUser), keys))?.userId).toBe("");
  });

  it("refuses a valid signature without transaction id", async () => {
    const noTransaction = "ad_network=1&ad_unit=2&reward_amount=1&reward_item=jeton&timestamp=1&user_id=u1";
    expect(await verifySsv(callback(noTransaction), keys)).toBeNull();
  });
});
