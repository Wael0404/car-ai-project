import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, Text, View, type TextInputInstance } from "react-native";
import { BarChart } from "@/components/charts";
import { RobotGuide, type RobotMood } from "@/components/Robot";
import { Button, Card, Field, IconTile, Pill, SectionTitle, Segmented, Skeleton, Txt, type IconName } from "@/components/ui";
import { t as tr, type TKey } from "@/i18n";
import { ApiError, isNetworkError } from "@/lib/api";
import { dateFr, km, tnd } from "@/lib/format";
import { l100, liters, parseDecimal, useAddCheckin, useDeleteCheckin, useFuelLog } from "@/lib/fuelLog";
import { gameFont, radius, space, useTheme, type Theme } from "@/lib/theme";
import type { ConsumptionVerdict, FuelLog } from "@/lib/types";

/* ------------------------------------ Look ------------------------------------ */

const VERDICT_TONE: Record<ConsumptionVerdict, "primary" | "success" | "warning" | "danger" | "neutral"> = {
  economical: "primary",
  normal: "success",
  slightly_high: "warning",
  high: "danger",
  check_entries: "neutral",
};
const VERDICT_ICON: Record<ConsumptionVerdict, IconName> = {
  economical: "leaf",
  normal: "checkmark-circle",
  slightly_high: "alert-circle",
  high: "warning",
  check_entries: "help-circle",
};
const VERDICT_MOOD: Record<ConsumptionVerdict, RobotMood> = {
  economical: "celebrate",
  normal: "happy",
  slightly_high: "thinking",
  high: "alert",
  check_entries: "thinking",
};

/** Zone colors of the gauge: economical, normal, a bit high, too high. */
const zoneColors = (t: Theme) => [t.primary, t.success, t.gold, t.danger];

/**
 * The car's consumption against its normal range: four colored zones
 * (economical, normal, a bit high, too high) and a marker on the value.
 */
function Gauge({ value, low, high }: { value: number; low: number; high: number }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const min = Math.min(low * 0.6, value * 0.9);
  const max = Math.max(high * 1.45, value * 1.08);
  const x = (v: number) => ((Math.min(Math.max(v, min), max) - min) / (max - min)) * width;
  const stops = [min, low, high, high * 1.15, max];
  const colors = zoneColors(t);
  const markerX = x(value);
  return (
    <View
      accessible
      accessibilityLabel={tr("fuel.card.gaugeA11y", { value: l100(value), low: l100(low), high: l100(high) })}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height: 52, justifyContent: "center", direction: "ltr" }}
    >
      {width > 0 ? (
        <>
          <View style={{ flexDirection: "row", height: 16, gap: 2 }}>
            {colors.map((c, i) => (
              <View
                key={c}
                style={{
                  width: Math.max(0, x(stops[i + 1]!) - x(stops[i]!) - 2),
                  backgroundColor: c,
                  opacity: 0.85,
                  borderTopLeftRadius: i === 0 ? 8 : 2,
                  borderBottomLeftRadius: i === 0 ? 8 : 2,
                  borderTopRightRadius: i === 3 ? 8 : 2,
                  borderBottomRightRadius: i === 3 ? 8 : 2,
                }}
              />
            ))}
          </View>
          {/* Marker: a raised pin on the car's value. */}
          <View style={{ position: "absolute", left: markerX - 9, top: 4, alignItems: "center" }}>
            <View style={{ width: 18, height: 28, borderRadius: 9, backgroundColor: t.card, borderWidth: 3, borderColor: t.text }} />
          </View>
          {/* Normal range bounds under the bar. */}
          {[low, high].map((v) => (
            <Text
              key={v}
              style={{ position: "absolute", top: 36, left: Math.min(Math.max(x(v) - 20, 0), width - 40), width: 40, textAlign: "center", fontFamily: gameFont.bold, fontSize: 12, lineHeight: 16, color: t.muted }}
            >
              {v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}
            </Text>
          ))}
        </>
      ) : null}
    </View>
  );
}

function Stat({ icon, label, value, tone = "primary" }: { icon: IconName; label: string; value: string; tone?: "primary" | "gold" | "success" }) {
  return (
    <View style={{ flex: 1, alignItems: "center", gap: 4 }} accessible accessibilityLabel={`${label}: ${value}`}>
      <IconTile icon={icon} tone={tone} size={38} />
      <Txt style={{ fontFamily: gameFont.extrabold, fontSize: 16, lineHeight: 23, textAlign: "center" }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Txt>
      <Txt variant="micro" tone="muted" style={{ textAlign: "center" }} numberOfLines={2}>
        {label}
      </Txt>
    </View>
  );
}

/* --------------------------------- Consumption --------------------------------- */

/** Big number, verdict, gauge against the normal range, Robi's advice, stats and weekly bars. */
export function ConsumptionCard({ log, compact = false }: { log: FuelLog; compact?: boolean }) {
  const t = useTheme();
  const c = log.consumption;
  const avg = c.avgL100;

  if (avg === null || !log.norm || !log.verdict) {
    const key = (c.missing ? `fuel.missing.${c.missing}` : "fuel.missing.no_entries") as TKey;
    return (
      <RobotGuide mood={c.missing === "need_second" ? "happy" : "wave"} title={tr("fuel.card.title")} compact={compact}>
        {tr(key, { km: km(c.km) })}
      </RobotGuide>
    );
  }
  const verdict = log.verdict;
  const bars = c.periods
    .filter((p) => p.l100 !== null)
    .map((p) => ({ key: `${p.from}-${p.to}`, label: dateFr(p.to).slice(0, 5), longLabel: `${dateFr(p.from).slice(0, 5)} → ${dateFr(p.to).slice(0, 5)}`, value: p.l100! }));

  return (
    <View style={{ gap: space.lg }}>
      <Card tone={verdict === "high" ? "danger" : verdict === "slightly_high" ? "gold" : verdict === "check_entries" ? "default" : "success"} style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm }}>
          <Txt variant="heading">{tr("fuel.card.title")}</Txt>
          <Pill label={tr(`fuel.verdict.${verdict}` as TKey)} tone={VERDICT_TONE[verdict]} icon={VERDICT_ICON[verdict]} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: space.sm, direction: "ltr", alignSelf: "flex-start" }}>
          <Text style={{ fontFamily: gameFont.extrabold, fontSize: 46, lineHeight: 58, color: t.text, fontVariant: ["tabular-nums"] }}>
            {avg.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
          </Text>
          <Txt variant="bodyStrong" tone="muted">
            {tr("fuel.unit.l100", { n: "" }).trim()}
          </Txt>
        </View>
        <Txt variant="caption" tone="muted" style={{ marginTop: -space.sm }}>
          {tr("fuel.card.avg", { km: km(c.km), days: c.days })}
        </Txt>
        <Gauge value={avg} low={log.norm.lowL100} high={log.norm.highL100} />
        <View style={{ gap: 2 }}>
          <Txt variant="caption">{tr("fuel.card.normal", { low: log.norm.lowL100.toLocaleString("fr-FR"), high: l100(log.norm.highL100) })}</Txt>
          <Txt variant="micro" tone="muted">
            {log.norm.source === "ai"
              ? log.norm.officialL100 !== null
                ? tr("fuel.card.official", { n: l100(log.norm.officialL100) })
                : ""
              : log.normPending
                ? tr("fuel.card.checking")
                : tr("fuel.card.estimate")}
          </Txt>
        </View>
      </Card>

      {!compact ? (
        <>
          <RobotGuide mood={VERDICT_MOOD[verdict]} compact>
            {tr(`fuel.robi.${verdict}` as TKey)}
          </RobotGuide>
          <Card style={{ flexDirection: "row", gap: space.sm }}>
            <Stat icon="cash-outline" tone="gold" label={tr("fuel.card.cost")} value={log.costPer100Tnd !== null ? tnd(log.costPer100Tnd) : "—"} />
            <Stat icon="speedometer-outline" label={tr("fuel.card.tracked")} value={km(c.km)} />
            <Stat icon="water-outline" tone="success" label={tr("fuel.card.fuelUsed")} value={liters(c.liters)} />
          </Card>
          {bars.length >= 2 ? (
            <Card>
              <Txt variant="heading">{tr("fuel.chart.title")}</Txt>
              <BarChart bars={bars} formatValue={(v) => l100(v)} formatTick={(v) => v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} accessibilityLabel={tr("fuel.chart.a11y")} />
            </Card>
          ) : null}
          <Txt variant="micro" tone="muted" style={{ textAlign: "center" }}>
            {tr("fuel.card.precise")}
          </Txt>
        </>
      ) : null}
    </View>
  );
}

/* ------------------------------------ History ------------------------------------ */

export function CheckinList({ vehicleId, log }: { vehicleId: string; log: FuelLog }) {
  const t = useTheme();
  const remove = useDeleteCheckin(vehicleId);
  if (log.entries.length === 0) return null;
  return (
    <>
      <SectionTitle>{tr("fuel.history.title")}</SectionTitle>
      <Card padded={false} style={{ overflow: "hidden", gap: 0 }}>
        {log.entries.map((e, i) => {
          const date = dateFr(e.date.slice(0, 10));
          const fuelText = e.liters > 0 ? (e.amountTnd !== null ? `${tnd(e.amountTnd)} · ${liters(e.liters)}` : liters(e.liters)) : tr("fuel.history.noFuel");
          return (
            <View key={e.id} style={{ flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: t.border }}>
              <IconTile icon={e.liters > 0 ? "water" : "speedometer-outline"} tone={e.liters > 0 ? "success" : "neutral"} size={36} />
              <View style={{ flex: 1 }}>
                <Txt variant="bodyStrong">{km(e.odometerKm)}</Txt>
                <Txt variant="caption" tone="muted">{`${date} · ${fuelText}`}</Txt>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tr("fuel.history.deleteA11y", { date })}
                hitSlop={10}
                disabled={remove.isPending}
                onPress={() =>
                  Alert.alert(tr("fuel.history.deleteTitle"), tr("fuel.history.deleteText"), [
                    { text: tr("common.cancel"), style: "cancel" },
                    { text: tr("common.delete"), style: "destructive", onPress: () => remove.mutate(e.id) },
                  ])
                }
              >
                <Ionicons name="trash-outline" size={20} color={t.muted} />
              </Pressable>
            </View>
          );
        })}
      </Card>
    </>
  );
}

/* ------------------------------------ Check-in ------------------------------------ */

export type FuelMode = "dt" | "l" | "none";

/**
 * State and checks of a check-in being typed (odometer + fuel in dinars or
 * liters), shared by the check-in screen and the home widget.
 */
export function useCheckinDraft(vehicleId: string, log: FuelLog | undefined, onSaved: (log: FuelLog, first: boolean) => void) {
  const add = useAddCheckin(vehicleId);
  const [kmText, setKmText] = useState("");
  const [mode, setModeState] = useState<FuelMode>("dt");
  const [amount, setAmount] = useState("");
  const [priceText, setPriceText] = useState<string | null>(null);
  const [error, setError] = useState<{ field: "km" | "fuel" | "price" | "form"; text: string } | null>(null);

  const floor = log ? Math.max(log.mileageKm ?? 0, log.entries[0]?.odometerKm ?? 0) : 0;
  const price = priceText !== null ? parseDecimal(priceText) : (log?.priceTnd ?? null);
  const value = parseDecimal(amount);
  const litersPreview = mode === "dt" && value !== null && value > 0 && price ? value / price : null;

  function submit() {
    if (!log) return;
    setError(null);
    const odometer = Number(kmText.replace(/\D/g, ""));
    if (!kmText.trim() || !Number.isFinite(odometer)) return setError({ field: "km", text: tr("fuel.err.km") });
    if (odometer < floor) return setError({ field: "km", text: tr("fuel.err.kmLower", { km: km(floor) }) });
    const input: { odometerKm: number; liters?: number; amountTnd?: number; priceTnd?: number } = { odometerKm: odometer };
    if (!log.electric && mode !== "none") {
      if (value === null || value <= 0) return setError({ field: "fuel", text: tr("fuel.err.fuel") });
      if (mode === "l") input.liters = value;
      else {
        if (!price || price <= 0) return setError({ field: "price", text: tr("fuel.err.price") });
        input.amountTnd = value;
        input.priceTnd = price;
      }
    }
    const first = log.entries.length === 0;
    add.mutate(input, {
      onSuccess: (fresh) => {
        setKmText("");
        setAmount("");
        onSaved(fresh, first);
      },
      onError: (err) => {
        const code = err instanceof ApiError ? err.code : undefined;
        const text =
          code === "KM_LOWER"
            ? tr("fuel.err.kmLower", { km: km(floor) })
            : code === "KM_JUMP"
              ? tr("fuel.err.kmJump")
              : code === "NEED_PRICE"
                ? tr("fuel.err.price")
                : isNetworkError(err)
                  ? err.message
                  : tr("fuel.err.save");
        setError({ field: code === "KM_LOWER" || code === "KM_JUMP" ? "km" : code === "NEED_PRICE" ? "price" : "form", text });
      },
    });
  }

  return {
    kmText,
    setKmText: (s: string) => setKmText(s.replace(/[^\d\s]/g, "")),
    mode,
    setMode: (m: FuelMode) => {
      setModeState(m);
      setError(null);
    },
    amount,
    setAmount: (s: string) => setAmount(s.replace(/[^\d.,]/g, "")),
    priceText,
    setPriceText: (s: string | null) => setPriceText(s === null ? null : s.replace(/[^\d.,]/g, "")),
    error,
    floor,
    litersPreview,
    submit,
    saving: add.isPending,
  };
}

/** "Essence" / "بنزين"... for the label of the fuel field. */
export function fuelName(fuel: string | null): string {
  return fuel === "Diesel" ? tr("vehicle.fuel.diesel") : fuel === "Essence" ? tr("vehicle.fuel.essence") : (fuel ?? "");
}

/**
 * This week's check-in: the odometer, and the fuel put in since the last
 * check-in, in dinars (turned into liters with the price per liter) or in
 * liters. Electric cars: the odometer only.
 */
export function CheckinForm({
  vehicleId,
  onSaved,
  focus,
}: {
  vehicleId: string;
  onSaved: (log: FuelLog, first: boolean) => void;
  /** The box to type in first, the phone's keyboard open on it (from the home-screen widget). */
  focus?: "km" | "fuel";
}) {
  const t = useTheme();
  const { data: log, isLoading } = useFuelLog(vehicleId);
  const d = useCheckinDraft(vehicleId, log, onSaved);
  const kmRef = useRef<TextInputInstance>(null);
  const amountRef = useRef<TextInputInstance>(null);
  const ready = !!log;
  const fuelFirst = focus === "fuel" && !!log && !log.electric;

  // Once the form shows: the keyboard opens on the box asked for (after the
  // screen's opening animation, else Android may not show it).
  useEffect(() => {
    if (!focus || !ready) return;
    const timer = setTimeout(() => (fuelFirst ? amountRef : kmRef).current?.focus(), 350);
    return () => clearTimeout(timer);
  }, [focus, ready, fuelFirst]);

  if (isLoading || !log) return <Skeleton height={260} style={{ borderRadius: radius.xl }} />;
  const fuelLabel = fuelName(log.fuel);

  return (
    <View style={{ gap: space.lg }}>
      {!log.due && log.entries.length > 0 ? (
        <Card tone="success" style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
          <Ionicons name="checkmark-circle" size={24} color={t.success} />
          <Txt variant="caption" style={{ flex: 1 }}>
            {tr("fuel.checkin.alreadyDone")}
          </Txt>
        </Card>
      ) : null}

      <Card style={{ gap: space.lg }}>
        <Field
          ref={kmRef}
          label={tr("fuel.checkin.km")}
          icon="speedometer-outline"
          keyboardType="number-pad"
          value={d.kmText}
          onChangeText={d.setKmText}
          placeholder={d.floor > 0 ? String(d.floor) : tr("fuel.checkin.kmPlaceholder")}
          helper={d.floor > 0 ? tr("fuel.checkin.kmHelper", { km: km(d.floor) }) : undefined}
          error={d.error?.field === "km" ? d.error.text : null}
          maxLength={9}
        />

        {log.electric ? (
          <Txt variant="caption" tone="muted">
            {tr("fuel.checkin.electric")}
          </Txt>
        ) : (
          <View style={{ gap: space.md }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm }}>
              <Txt style={{ fontFamily: gameFont.semibold, fontSize: 15, lineHeight: 22, flexShrink: 1 }}>{tr("fuel.checkin.fuelQ")}</Txt>
              {fuelLabel ? <Pill label={fuelLabel} tone="primary" icon="water" /> : null}
            </View>
            <Segmented<FuelMode>
              value={d.mode}
              onChange={d.setMode}
              options={[
                { value: "dt", label: tr("fuel.checkin.inDinars"), icon: "cash-outline" },
                { value: "l", label: tr("fuel.checkin.inLiters"), icon: "water-outline" },
                { value: "none", label: tr("fuel.checkin.none"), icon: "close-circle-outline" },
              ]}
            />
            {d.mode === "none" ? (
              <Txt variant="caption" tone="muted">
                {tr("fuel.checkin.noneHint")}
              </Txt>
            ) : (
              <>
                <Field
                  ref={amountRef}
                  label={d.mode === "dt" ? tr("fuel.checkin.amount") : tr("fuel.checkin.liters")}
                  icon={d.mode === "dt" ? "cash-outline" : "water-outline"}
                  keyboardType="decimal-pad"
                  value={d.amount}
                  onChangeText={d.setAmount}
                  placeholder={d.mode === "dt" ? tr("fuel.checkin.amountPlaceholder") : tr("fuel.checkin.litersPlaceholder")}
                  helper={d.litersPreview !== null ? tr("fuel.checkin.equals", { liters: liters(d.litersPreview) }) : tr("fuel.checkin.severalFills")}
                  error={d.error?.field === "fuel" ? d.error.text : null}
                  maxLength={7}
                />
                {d.mode === "dt" ? (
                  d.priceText === null && log.priceTnd ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                      <Txt variant="caption" tone="muted" style={{ flex: 1 }}>
                        {tr("fuel.checkin.price", { price: tnd(log.priceTnd) })}
                      </Txt>
                      <Pressable accessibilityRole="button" hitSlop={10} onPress={() => d.setPriceText(String(log.priceTnd).replace(".", ","))}>
                        <Txt variant="caption" tone="primary" style={{ fontFamily: gameFont.bold }}>
                          {tr("fuel.checkin.priceEdit")}
                        </Txt>
                      </Pressable>
                    </View>
                  ) : (
                    <Field
                      label={tr("fuel.checkin.priceLabel")}
                      icon="pricetag-outline"
                      keyboardType="decimal-pad"
                      value={d.priceText ?? ""}
                      onChangeText={d.setPriceText}
                      placeholder="2,525"
                      error={d.error?.field === "price" ? d.error.text : null}
                      maxLength={6}
                    />
                  )
                ) : null}
              </>
            )}
          </View>
        )}

        {d.error?.field === "form" ? (
          <Txt variant="caption" tone="danger">
            {d.error.text}
          </Txt>
        ) : null}
        <Button label={tr("fuel.checkin.save")} icon="checkmark-circle" onPress={d.submit} loading={d.saving} />
      </Card>
    </View>
  );
}

/* ------------------------------------ Garage ------------------------------------ */

/** On the garage: this week's check-in is waiting for one or more cars. */
export function WeeklyCheckinCard({ dueIds }: { dueIds: string[] }) {
  if (dueIds.length === 0) return null;
  return (
    <Card tone="primary" style={{ gap: space.md }}>
      <RobotGuide mood="wave" title={tr("fuel.widget.title")} compact>
        {dueIds.length > 1 ? `${tr("fuel.widget.text")} ${tr("fuel.widget.many", { n: dueIds.length })}` : tr("fuel.widget.text")}
      </RobotGuide>
      <Button label={tr("fuel.widget.go")} icon="speedometer" onPress={() => router.push({ pathname: "/checkin", params: { vehicleId: dueIds[0]! } } as never)} />
    </Card>
  );
}

/* --------------------------------- Car screen tab --------------------------------- */

/** "Conso" tab of a car: consumption, the check-in button and the readings. */
export function FuelSection({ vehicleId }: { vehicleId: string }) {
  const { data: log, isLoading, error, refetch } = useFuelLog(vehicleId);
  if (isLoading) return <Skeleton height={240} style={{ borderRadius: radius.xl }} />;
  if (!log) {
    return (
      <RobotGuide mood="alert" title={tr("common.connectionTitle")} action={{ label: tr("common.retry"), onPress: () => void refetch() }}>
        {error instanceof Error ? error.message : tr("fuel.err.save")}
      </RobotGuide>
    );
  }
  return (
    <View style={{ gap: space.lg }}>
      <ConsumptionCard log={log} />
      <Button
        label={tr("fuel.card.add")}
        icon="speedometer"
        variant={log.due ? "primary" : "secondary"}
        onPress={() => router.push({ pathname: "/checkin", params: { vehicleId } } as never)}
      />
      <CheckinList vehicleId={vehicleId} log={log} />
    </View>
  );
}
