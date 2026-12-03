import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ColorPicker } from "@/components/ColorPicker";
import { EMPTY_MANUAL_CAR, ManualCarFields, manualReady, manualYear, type ManualCar } from "@/components/ManualCarFields";
import { cleanHints, OwnerHintsFields } from "@/components/OwnerHintsFields";
import { RequireAuth } from "@/components/RequireAuth";
import { RobotGuide } from "@/components/Robot";
import { NoCreditsCard, tokens, useRobiMood } from "@/components/Tokens";
import { Button, Field, Segmented, Txt } from "@/components/ui";
import { t as tr, dirIcon, type TKey } from "@/i18n";
import { ApiError, isNoCredits } from "@/lib/api";
import { useCredits } from "@/lib/credits";
import { PAINT_COLORS, space, useTheme } from "@/lib/theme";
import type { OwnerHints } from "@/lib/types";
import { useAddVehicle } from "@/lib/vehicles";
import { useRobi } from "@/components/RobiToast";
import { normalizeVin, vinError } from "@/lib/vin";
import { GameBackground } from "@/components/game";

type Mode = "vin" | "manual";
/** With the carte grise: VIN, card details, color. Without: the car picked in lists, color. */
const STEPS: Record<Mode, TKey[]> = {
  vin: ["screens.addVehicle.steps.vin", "screens.addVehicle.steps.card", "screens.addVehicle.steps.color"],
  manual: ["screens.addVehicle.steps.car", "screens.addVehicle.steps.color"],
};

function Progress({ step, mode }: { step: number; mode: Mode }) {
  const t = useTheme();
  const steps = STEPS[mode];
  const params = { step: step + 1, total: steps.length, name: tr(steps[step]!) };
  return (
    <View style={{ gap: space.sm }} accessibilityLabel={tr("screens.addVehicle.progressLabel", params)}>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {steps.map((s, i) => (
          <View key={s} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= step ? t.primary : t.border }} />
        ))}
      </View>
      <Txt variant="caption" tone="muted">
        {tr("screens.addVehicle.progress", params)}
      </Txt>
    </View>
  );
}

function AddVehicleForm() {
  const t = useTheme();
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<Mode>("vin");
  const [car, setCar] = useState<ManualCar>(EMPTY_MANUAL_CAR);
  const [vin, setVin] = useState("");
  const [hints, setHints] = useState<OwnerHints>({});
  const [nickname, setNickname] = useState("");
  const [color, setColor] = useState(PAINT_COLORS[2]!.hex);
  const add = useAddVehicle();
  const credits = useCredits();
  const robi = useRobi();

  const normalized = normalizeVin(vin);
  const localError = vinError(vin);
  const vinReady = normalized.length === 17 && !localError;
  // Not enough tokens (402): a rewarded video on this step, then submit again.
  const noCredits = isNoCredits(add.error);
  const cost = credits.data?.prices.vehicleAnalysis ?? 0;
  const short = noCredits || (credits.data !== undefined && credits.data.balance < cost);
  const { mood } = useRobiMood(cost);
  // Another 4xx answer is about the VIN (invalid, already added): fix it on step 1.
  const vinProblem = add.error instanceof ApiError && add.error.status < 500 && !noCredits;
  const serverError = add.error
    ? vinProblem
      ? add.error.message
      : tr("screens.addVehicle.serverError")
    : null;

  // The color step is the last one in both modes.
  const lastStep = STEPS[mode].length - 1;
  const firstReady = mode === "vin" ? vinReady : manualReady(car);

  function submit() {
    const common = { nickname: nickname.trim() || undefined, color };
    add.mutate(
      mode === "vin"
        ? { vin: normalized, ...common, ...cleanHints(hints) }
        : {
            manual: true,
            make: car.make.trim(),
            model: car.model.trim(),
            year: manualYear(car),
            fuel: car.fuel,
            engine: car.engine.trim() || undefined,
            gearbox: car.gearbox ?? undefined,
            ...common,
          },
      {
        onSuccess: (vehicle) => {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          robi.say(tr("screens.addVehicle.addedText"), { title: tr("screens.addVehicle.addedTitle"), mood: "celebrate" });
          router.replace({ pathname: "/vehicle/[id]", params: { id: vehicle.id } });
        },
        // Only a VIN problem sends the owner back to the first step; a network
        // error stays here so a retry is one tap.
        onError: (err) => {
          if (err instanceof ApiError && err.status < 500 && !isNoCredits(err)) setStep(0);
        },
      },
    );
  }

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: t.bg }}>
      <GameBackground />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.xl }} keyboardShouldPersistTaps="handled">
          <Progress step={step} mode={mode} />

          {step === 0 && (
            <Segmented<Mode>
              value={mode}
              onChange={(m) => {
                setMode(m);
                if (add.error) add.reset(); // the old error was about the other way
              }}
              options={[
                { value: "vin", label: tr("screens.addVehicle.mode.vin"), icon: "document-text-outline" },
                { value: "manual", label: tr("screens.addVehicle.mode.manual"), icon: "list-outline" },
              ]}
            />
          )}

          {step === 0 && mode === "manual" && (
            <>
              <RobotGuide mood="happy" title={tr("screens.addVehicle.manual.title")}>
                {tr("screens.addVehicle.manual.text")}
              </RobotGuide>
              <ManualCarFields
                value={car}
                onChange={(c) => {
                  setCar(c);
                  if (add.error) add.reset();
                }}
              />
              {vinProblem && serverError ? (
                <Txt tone="danger" accessibilityLiveRegion="polite">
                  {serverError}
                </Txt>
              ) : null}
            </>
          )}

          {step === 0 && mode === "vin" && (
            <>
              <RobotGuide mood="happy" title={tr("screens.addVehicle.whereVinTitle")}>
                {tr("screens.addVehicle.whereVinText")}
              </RobotGuide>
              <Field
                label={tr("screens.addVehicle.vinLabel")}
                icon="finger-print-outline"
                value={vin}
                onChangeText={(v) => {
                  setVin(v.toUpperCase());
                  if (add.error) add.reset(); // the old server error no longer applies
                }}
                accessibilityHint={tr("screens.addVehicle.vinHint")}
                placeholder="ZFA31200003E60330"
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={21}
                error={localError && normalized.length >= 17 ? localError : vinProblem ? serverError : null}
                helper={localError && normalized.length < 17 ? localError : vinReady ? tr("screens.addVehicle.vinFormatOk") : undefined}
                style={{ letterSpacing: 1.5, fontVariant: ["tabular-nums"] }}
              />
            </>
          )}

          {step === 1 && mode === "vin" && (
            <>
              <RobotGuide mood="thinking" title={tr("screens.addVehicle.preciseTitle")}>
                {tr("screens.addVehicle.preciseText")}
              </RobotGuide>
              <OwnerHintsFields value={hints} onChange={setHints} />
            </>
          )}

          {step === lastStep && (
            <>
              <RobotGuide mood={mood} title={tr("screens.addVehicle.lastTitle")}>
                {tr("screens.addVehicle.lastText")}
              </RobotGuide>
              <View style={{ gap: space.md }}>
                <Txt variant="bodyStrong">{tr("screens.addVehicle.colorLabel")}</Txt>
                <ColorPicker value={color} onChange={setColor} />
              </View>
              <Field
                label={tr("screens.addVehicle.nicknameLabel")}
                icon="pricetag-outline"
                value={nickname}
                onChangeText={setNickname}
                placeholder={tr("screens.addVehicle.nicknamePlaceholder")}
                maxLength={60}
                accessibilityHint={tr("screens.addVehicle.nicknameHint")}
              />
              {short ? (
                <NoCreditsCard robot={false} needed={cost} onEarned={() => add.reset()} />
              ) : credits.data && cost > 0 ? (
                <Txt variant="caption" tone="muted">
                  {tr("credits.addVehicle.cost", { cost: tokens(cost), balance: tokens(credits.data.balance) })}
                </Txt>
              ) : null}
              {serverError && !vinProblem && !noCredits ? (
                <Txt tone="danger" accessibilityLiveRegion="polite">
                  {serverError}
                </Txt>
              ) : null}
            </>
          )}
        </ScrollView>

        <View style={{ padding: space.lg, gap: space.sm, borderTopWidth: 2, borderTopColor: t.border, backgroundColor: t.card }}>
          {step === 0 && <Button label={tr("common.continue")} icon={dirIcon("arrow-forward")} onPress={() => setStep(1)} disabled={!firstReady} />}
          {step === 0 && mode === "manual" && !firstReady ? (
            <Txt variant="caption" tone="muted" style={{ textAlign: "center" }}>
              {tr("screens.addVehicle.manual.missing")}
            </Txt>
          ) : null}
          {step === 1 && mode === "vin" && (
            <>
              <Button label={tr("common.continue")} icon={dirIcon("arrow-forward")} onPress={() => setStep(2)} />
              <Button label={tr("screens.addVehicle.skipStep")} variant="ghost" onPress={() => setStep(2)} />
            </>
          )}
          {step === lastStep && <Button label={tr("screens.addVehicle.submit")} icon="checkmark-circle-outline" cost={cost || undefined} onPress={submit} loading={add.isPending} />}
          {step > 0 && !add.isPending && <Button label={tr("common.back")} variant="ghost" size="md" onPress={() => setStep(step - 1)} />}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export default function AddVehicle() {
  return (
    <RequireAuth>
      <AddVehicleForm />
    </RequireAuth>
  );
}
