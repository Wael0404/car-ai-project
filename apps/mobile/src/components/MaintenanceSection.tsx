import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { DoneSheet } from "@/components/DoneSheet";
import { RobotGuide } from "@/components/Robot";
import { Appear, Button, Card, Field, Pill, SectionTitle, Skeleton, Txt, type IconName } from "@/components/ui";
import { dirIcon, t as tr, tp, type TKey } from "@/i18n";
import { dateFr, km } from "@/lib/format";
import { font, radius, space, useTheme } from "@/lib/theme";
import type { Maintenance, MaintenanceItem } from "@/lib/types";
import { useUpdateVehicle } from "@/lib/vehicles";
import { useRobi } from "@/components/RobiToast";

const ACTION_KEY: Record<MaintenanceItem["action"], TKey> = {
  remplacer: "vehicle.action.remplacer",
  controler: "vehicle.action.controler",
  vidanger: "vehicle.action.vidanger",
  nettoyer: "vehicle.action.nettoyer",
};

/** "Remplacer", "Contrôler"... in the owner's language ("" if unknown). */
function actionLabel(action: MaintenanceItem["action"]): string {
  const key = ACTION_KEY[action];
  return key ? tr(key) : "";
}

const CATEGORY_KEY: Record<string, TKey> = {
  moteur: "vehicle.category.moteur",
  filtres: "vehicle.category.filtres",
  distribution: "vehicle.category.distribution",
  allumage: "vehicle.category.allumage",
  freinage: "vehicle.category.freinage",
  refroidissement: "vehicle.category.refroidissement",
  transmission: "vehicle.category.transmission",
  pneus: "vehicle.category.pneus",
  climatisation: "vehicle.category.climatisation",
  electricite: "vehicle.category.electricite",
  autre: "vehicle.category.autre",
};

/** Category name in the owner's language ("Moteur" / "المحرك"); an unknown category is returned as it is. */
export function categoryLabel(cat: string): string {
  const key = Object.prototype.hasOwnProperty.call(CATEGORY_KEY, cat) ? CATEGORY_KEY[cat] : undefined;
  return key ? tr(key) : cat;
}

/**
 * Same labels as categoryLabel(), as an object: each read gives the text in
 * the current language; an unknown category gives undefined.
 */
export const CATEGORY_LABEL: Record<string, string> = Object.defineProperties(
  {} as Record<string, string>,
  Object.fromEntries(Object.keys(CATEGORY_KEY).map((cat) => [cat, { get: () => categoryLabel(cat), enumerable: true }])),
);

export const CATEGORY_ICON: Record<string, IconName> = {
  moteur: "color-fill-outline",
  filtres: "funnel-outline",
  distribution: "cog-outline",
  allumage: "flash-outline",
  freinage: "disc-outline",
  refroidissement: "thermometer-outline",
  transmission: "settings-outline",
  pneus: "radio-button-on-outline",
  climatisation: "snow-outline",
  electricite: "battery-charging-outline",
  autre: "build-outline",
};

function dueText(item: MaintenanceItem): string {
  // Timing belt/chain never marked done: we cannot assume it was changed.
  if (item.unknownHistory && item.category === "distribution") return tr("vehicle.due.unknownTiming");
  let kmPart: string | null = null;
  if (item.nextDueKm !== null) {
    kmPart =
      item.kmLeft !== null && item.kmLeft <= 0
        ? tr("vehicle.due.overKm", { km: km(-item.kmLeft) })
        : tr("vehicle.due.inKm", { left: km(item.kmLeft ?? 0), at: km(item.nextDueKm) });
  }
  const datePart = item.nextDueDate ? tr("vehicle.due.beforeDate", { date: dateFr(item.nextDueDate) }) : null;
  if (kmPart && datePart) return tr("vehicle.or", { a: kmPart, b: datePart });
  return kmPart || datePart || tr("vehicle.due.byCheck");
}

function interval(item: MaintenanceItem): string {
  const byKm = item.intervalKm ? tr("every.km", { km: km(item.intervalKm) }) : "";
  const byMonths = item.intervalMonths ? tp("vehicle.interval.months", item.intervalMonths) : "";
  if (byKm && byMonths) return tr("vehicle.or", { a: byKm, b: byMonths });
  return byKm || byMonths;
}

const openItem = (vehicleId: string, itemId: string) =>
  router.push({ pathname: "/maintenance/[vehicleId]/[itemId]", params: { vehicleId, itemId } });

function ItemCard({ item, vehicleId, mileageKm }: { item: MaintenanceItem; vehicleId: string; mileageKm: number | null }) {
  const t = useTheme();
  const [asking, setAsking] = useState(false);
  const tone = item.status === "overdue" ? t.danger : item.status === "soon" ? t.warning : t.success;
  const soft = item.status === "overdue" ? t.dangerSoft : item.status === "soon" ? t.warningSoft : t.successSoft;

  return (
    <Card style={{ gap: space.md }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr("vehicle.item.a11y", { name: item.name, due: dueText(item) })}
        onPress={() => openItem(vehicleId, item.id)}
        style={{ flexDirection: "row", gap: space.md }}
      >
        <View style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: soft, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name={CATEGORY_ICON[item.category] ?? "build-outline"} size={22} color={tone} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="bodyStrong">{item.name}</Txt>
          <Txt variant="caption" style={{ color: tone }}>
            {actionLabel(item.action)} · {dueText(item)}
          </Txt>
          <Txt variant="micro" tone="muted">
            {interval(item)}
            {item.lastDoneKm !== null ? ` · ${tr("vehicle.item.doneAt", { km: km(item.lastDoneKm) })}` : ""}
          </Txt>
        </View>
        <Ionicons name={dirIcon("chevron-forward")} size={20} color={t.muted} style={{ alignSelf: "center" }} />
      </Pressable>
      {item.note ? (
        <Txt variant="caption" tone="muted">
          {item.note}
        </Txt>
      ) : null}
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Button label={tr("vehicle.item.pricesAndShops")} icon="pricetags-outline" variant="secondary" size="md" onPress={() => openItem(vehicleId, item.id)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={tr("vehicle.item.done")} icon="checkmark-done-outline" variant="ghost" size="md" onPress={() => setAsking(true)} />
        </View>
      </View>
      {asking ? (
        <DoneSheet vehicleId={vehicleId} itemId={item.id} itemName={item.name} currentKm={mileageKm} onClose={() => setAsking(false)} />
      ) : null}
    </Card>
  );
}

function MileageCard({ vehicleId, mileageKm }: { vehicleId: string; mileageKm: number | null }) {
  const t = useTheme();
  const update = useUpdateVehicle(vehicleId);
  const robi = useRobi();
  const [editing, setEditing] = useState(mileageKm === null);
  const [input, setInput] = useState(mileageKm !== null ? String(mileageKm) : "");
  const value = Number(input);
  const valid = input.length > 0 && Number.isFinite(value);

  if (!editing && mileageKm !== null) {
    return (
      <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: t.primarySoft, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="speedometer-outline" size={22} color={t.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt variant="caption" tone="muted">
            {tr("vehicle.mileage.label")}
          </Txt>
          <Txt variant="title" style={{ fontVariant: ["tabular-nums"] }}>
            {km(mileageKm)}
          </Txt>
        </View>
        <View style={{ width: 120 }}>
          <Button label={tr("vehicle.mileage.edit")} icon="create-outline" variant="ghost" size="md" onPress={() => setEditing(true)} />
        </View>
      </Card>
    );
  }
  return (
    <Card>
      <Field
        label={tr("vehicle.mileage.fieldLabel")}
        icon="speedometer-outline"
        value={input}
        onChangeText={(v) => setInput(v.replace(/\D/g, "").slice(0, 7))}
        keyboardType="number-pad"
        placeholder={tr("vehicle.mileage.placeholder")}
        helper={tr("vehicle.mileage.helper")}
      />
      <Button
        label={tr("common.save")}
        icon="save-outline"
        loading={update.isPending}
        disabled={!valid}
        onPress={() =>
          update.mutate(
            { mileageKm: value },
            {
              onSuccess: () => {
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                robi.say(tr("vehicle.mileage.saved", { km: km(value) }), { title: tr("vehicle.noted"), mood: "celebrate" });
                setEditing(false);
              },
            },
          )
        }
      />
      {update.error ? (
        <Txt tone="danger" accessibilityLiveRegion="polite">
          {tr("vehicle.mileage.notSaved", { message: update.error.message })}
        </Txt>
      ) : null}
      {mileageKm !== null ? <Button label={tr("common.cancel")} variant="ghost" size="md" onPress={() => setEditing(false)} /> : null}
    </Card>
  );
}

const GROUPS: Array<{ status: MaintenanceItem["status"]; titleKey: TKey }> = [
  { status: "overdue", titleKey: "vehicle.groups.overdue" },
  { status: "soon", titleKey: "vehicle.groups.soon" },
  { status: "ok", titleKey: "vehicle.groups.later" },
];

/** The AI disclaimer, with the plan's reliability when there is one. */
function disclaimerKey(confidence: string | null | undefined): TKey {
  if (!confidence) return "vehicle.plan.disclaimer";
  if (confidence === "high") return "vehicle.plan.disclaimerHigh";
  if (confidence === "medium") return "vehicle.plan.disclaimerMedium";
  return "vehicle.plan.disclaimerLow";
}

export function MaintenanceSection({
  vehicleId,
  mileageKm,
  data,
  loading,
  error,
  onRetry,
}: {
  vehicleId: string;
  mileageKm: number | null;
  data: Maintenance | undefined;
  loading: boolean;
  error?: Error | null;
  onRetry?: () => void;
}) {
  const [showLater, setShowLater] = useState(false);
  const items = data?.items ?? [];
  const count = (s: MaintenanceItem["status"]) => items.filter((i) => i.status === s).length;

  return (
    <View style={{ gap: space.lg }}>
      <MileageCard key={String(mileageKm)} vehicleId={vehicleId} mileageKm={mileageKm} />

      {error && !data ? (
        <RobotGuide mood="alert" title={tr("common.connectionTitle")} action={onRetry ? { label: tr("common.retry"), onPress: onRetry } : undefined}>
          {tr("vehicle.plan.loadError")}
        </RobotGuide>
      ) : loading || data?.status === "PENDING" ? (
        <View style={{ gap: space.md }}>
          <Skeleton height={110} />
          <Skeleton height={110} />
        </View>
      ) : data?.status === "FAILED" ? (
        <RobotGuide mood="alert" title={tr("vehicle.plan.failedTitle")}>
          {tr("vehicle.plan.failedText")}
        </RobotGuide>
      ) : mileageKm === null ? null : (
        <>
          <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
            <Pill label={tr("vehicle.pills.overdue", { count: count("overdue") })} tone={count("overdue") ? "danger" : "neutral"} icon="alert-circle" />
            <Pill label={tr("vehicle.pills.soon", { count: count("soon") })} tone={count("soon") ? "warning" : "neutral"} icon="time" />
            <Pill label={tr("vehicle.pills.later", { count: count("ok") })} tone="success" icon="checkmark-circle" />
          </View>

          {GROUPS.map((g) => {
            const list = items.filter((i) => i.status === g.status);
            if (list.length === 0) return null;
            const hidden = g.status === "ok" && !showLater;
            return (
              <View key={g.status} style={{ gap: space.md }}>
                <SectionTitle
                  action={
                    g.status === "ok" ? (
                      <Pressable onPress={() => setShowLater(!showLater)} accessibilityRole="button" hitSlop={10}>
                        <Txt variant="caption" tone="primary" style={{ fontFamily: font.semibold }}>
                          {showLater ? tr("common.hide") : tr("common.show")}
                        </Txt>
                      </Pressable>
                    ) : undefined
                  }
                >
                  {tr(g.titleKey)} ({list.length})
                </SectionTitle>
                {!hidden &&
                  list.map((i, n) => (
                    <Appear key={i.id} index={n}>
                      <ItemCard item={i} vehicleId={vehicleId} mileageKm={mileageKm} />
                    </Appear>
                  ))}
              </View>
            );
          })}

          <Txt variant="micro" tone="muted">
            {tr(disclaimerKey(data?.confidence))}
          </Txt>
        </>
      )}
    </View>
  );
}
