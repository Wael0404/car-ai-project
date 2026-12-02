import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { DoneSheet } from "@/components/DoneSheet";
import { Button, Card, Skeleton, Txt } from "@/components/ui";
import { t as tr, tp } from "@/i18n";
import { dateFr, dateLongFr, everyMonthsFr, km, monthsFr, tnd } from "@/lib/format";
import { font, radius, space, useTheme } from "@/lib/theme";
import type { OilLog } from "@/lib/types";
import { useOilLog, useUndoMaintenance } from "@/lib/vehicles";
import { useRobi } from "@/components/RobiToast";

type Next = NonNullable<OilLog["next"]>;
type Item = NonNullable<OilLog["item"]>;
type Entry = OilLog["entries"][number];

/** "Prochaine vidange demain / dans 12 jours / dans 3 mois". */
const nextInDays = (days: number) =>
  days === 1
    ? tr("history.oil.nextTomorrow")
    : days < 45
      ? tp("history.oil.nextInDays", days)
      : tr("history.oil.nextInMonths", { duration: monthsFr(Math.round(days / 30.44)) });

/**
 * The one sentence the owner needs: when is the next oil change. Whichever
 * limit (km or date) will come first leads, so a car that drives little is
 * told about the date.
 */
function nextText(n: Next, item: Item): { title: string; detail: string | null } {
  const dueKm = n.nextDueKm !== null ? km(n.nextDueKm) : null;
  const dueDate = n.nextDueDate ? dateFr(n.nextDueDate) : null;

  if (n.kmLeft !== null && n.kmLeft < 0) return { title: tr("history.oil.lateKm", { km: km(Math.abs(n.kmLeft)) }), detail: tr("history.oil.asap") };
  if (n.kmLeft === 0) return { title: tr("history.oil.dueNow"), detail: tr("history.oil.reachedKm", { km: dueKm }) };
  if (n.daysLeft !== null && n.daysLeft < 0 && dueDate) {
    return { title: tr("history.oil.lateSince", { date: dueDate }), detail: tr("history.oil.lateSinceDetail") };
  }
  if (n.daysLeft === 0) return { title: tr("history.oil.dueToday"), detail: dueKm ? tr("history.oil.orAtKm", { km: dueKm }) : null };
  if (n.status === "overdue") return { title: tr("history.oil.dueNow"), detail: null };

  // Share of the interval left on each side: the smaller one comes first.
  const kmShare = n.kmLeft !== null && item.intervalKm ? n.kmLeft / item.intervalKm : Infinity;
  const timeShare = n.daysLeft !== null && item.intervalMonths ? n.daysLeft / (item.intervalMonths * 30.44) : Infinity;
  if (n.daysLeft !== null && dueDate && timeShare < kmShare) {
    return {
      title: nextInDays(n.daysLeft),
      detail: dueKm ? tr("history.oil.beforeDateOrKm", { date: dueDate, km: dueKm }) : tr("history.oil.beforeDate", { date: dueDate }),
    };
  }
  if (n.kmLeft !== null && dueKm) {
    return {
      title: tr("history.oil.nextInKm", { km: km(n.kmLeft) }),
      detail: dueDate ? tr("history.oil.atKmOrDate", { km: dueKm, date: dueDate }) : tr("history.oil.atKm", { km: dueKm }),
    };
  }
  return { title: tr("history.oil.nextByCheck"), detail: null };
}

/** "8 000 km parcourus sur 10 000 km depuis la dernière vidange" (or the time, whichever is further). */
function usedText(n: Next, item: Item, last: Entry, mileageKm: number): string {
  const kmDone = Math.max(0, mileageKm - last.km);
  const monthsDone = Math.max(0, Math.round((Date.now() - new Date(`${last.date}T12:00:00`).getTime()) / (30.44 * 86_400_000)));
  const byKm = item.intervalKm ? kmDone / item.intervalKm : -1;
  const byTime = item.intervalMonths ? monthsDone / item.intervalMonths : -1;
  if (byKm >= byTime && item.intervalKm) {
    return kmDone > item.intervalKm
      ? tr("history.oil.intervalOver", { amount: km(kmDone - item.intervalKm) })
      : tr("history.oil.kmUsed", { done: km(kmDone), total: km(item.intervalKm) });
  }
  if (item.intervalMonths) {
    return monthsDone > item.intervalMonths
      ? tr("history.oil.intervalOver", { amount: monthsFr(monthsDone - item.intervalMonths) })
      : tr("history.oil.timeUsed", { done: monthsFr(monthsDone), total: monthsFr(item.intervalMonths) });
  }
  return "";
}

function Progress({ used, color, label }: { used: number; color: string; label: string }) {
  const t = useTheme();
  const pct = Math.round(used * 100);
  return (
    <View
      style={{ gap: 6 }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.min(pct, 100) }}
    >
      <View style={{ height: 10, borderRadius: 5, backgroundColor: t.card, overflow: "hidden" }}>
        <View style={{ height: 10, width: `${Math.min(100, Math.max(3, pct))}%`, backgroundColor: color, borderRadius: 5 }} />
      </View>
      {label ? <Txt variant="caption">{label}</Txt> : null}
    </View>
  );
}

export function OilLogCard({ vehicleId, mileageKm }: { vehicleId: string; mileageKm: number | null }) {
  const t = useTheme();
  const log = useOilLog(vehicleId);
  const undo = useUndoMaintenance(vehicleId);
  const robi = useRobi();
  // "other": enter a past oil change (from the paper logbook or an invoice).
  const [adding, setAdding] = useState<null | "today" | "other">(null);

  if (log.isLoading) return <Skeleton height={180} />;
  if (!log.data) {
    return (
      <Card>
        <Txt tone="muted">{tr("history.oil.loadError")}</Txt>
        <Button label={tr("common.retry")} icon="refresh" variant="ghost" size="md" onPress={() => void log.refetch()} />
      </Card>
    );
  }
  const d = log.data;
  if (d.status !== "READY" || !d.item) {
    return (
      <Card>
        <Header />
        <Txt tone="muted">
          {d.status === "PENDING" ? tr("history.oil.pending") : tr("history.oil.noProgram")}
        </Txt>
      </Card>
    );
  }

  const item = d.item;
  const n = d.next;
  // No oil change recorded: neutral colors, the due point is only a guess.
  const tone = !n || n.estimated ? t.text : n.status === "overdue" ? t.danger : n.status === "soon" ? t.warning : t.success;
  const soft = !n || n.estimated ? t.surface2 : n.status === "overdue" ? t.dangerSoft : n.status === "soon" ? t.warningSoft : t.successSoft;
  const text = n && !n.estimated ? nextText(n, item) : null;
  const last = d.entries.reduce<Entry | undefined>((best, e) => (!best || e.km > best.km ? e : best), undefined);
  const intervalParts = [item.intervalKm && tr("every.km", { km: km(item.intervalKm) }), item.intervalMonths && everyMonthsFr(item.intervalMonths)].filter(
    (p): p is string => Boolean(p),
  );
  const interval =
    intervalParts.length === 2 ? tr("history.oil.intervalOr", { a: intervalParts[0], b: intervalParts[1] }) : (intervalParts[0] ?? "");

  function confirmDelete(recordId: string, date: string) {
    Alert.alert(tr("history.oil.deleteTitle"), tr("history.oil.deleteMessage", { date: dateFr(date) }), [
      { text: tr("common.keep"), style: "cancel" },
      {
        text: tr("common.delete"),
        style: "destructive",
        onPress: () =>
          undo.mutate(recordId, {
            onSuccess: () => robi.say(tr("history.oil.deleted")),
            onError: (err) => Alert.alert(tr("history.deleteFailed"), err.message),
          }),
      },
    ]);
  }

  return (
    <Card style={{ gap: space.lg }}>
      <Header onAdd={() => setAdding(d.entries.length === 0 ? "other" : "today")} />

      {/* What is left before the next oil change */}
      {n && text ? (
        <View style={{ backgroundColor: soft, borderRadius: radius.md, padding: space.lg, gap: space.md }}>
          <View style={{ gap: 2 }} accessible accessibilityLabel={`${text.title}. ${text.detail ?? ""}`}>
            <Txt variant="heading" style={{ color: tone }}>
              {text.title}
            </Txt>
            {text.detail ? <Txt variant="caption">{text.detail}</Txt> : null}
          </View>
          {n.used !== null && last && mileageKm !== null ? (
            <Progress used={n.used} color={tone} label={usedText(n, item, last, mileageKm)} />
          ) : null}
        </View>
      ) : n?.estimated ? (
        <View style={{ backgroundColor: soft, borderRadius: radius.md, padding: space.lg, gap: space.md }}>
          <View style={{ gap: 2 }}>
            <Txt variant="heading">{tr("history.oil.unknownTitle")}</Txt>
            <Txt variant="caption">
              {n.nextDueKm !== null
                ? n.nextDueDate
                  ? tr("history.oil.estimateKmDate", { km: km(n.nextDueKm), date: dateFr(n.nextDueDate) })
                  : tr("history.oil.estimateKm", { km: km(n.nextDueKm) })
                : tr("history.oil.addLastHint")}
            </Txt>
          </View>
          <Button label={tr("history.oil.addLast")} icon="add-circle-outline" variant="secondary" onPress={() => setAdding("other")} />
          <Txt variant="caption" tone="muted">
            {tr("history.oil.lookInvoice")}
          </Txt>
        </View>
      ) : mileageKm === null ? (
        <Txt tone="muted">{tr("history.oil.needKm")}</Txt>
      ) : null}

      {interval ? (
        <Txt variant="caption" tone="muted">
          {tr("history.oil.recommended", { interval })}
        </Txt>
      ) : null}

      {/* Every oil change, newest first */}
      {d.entries.length === 0 ? (
        n?.estimated ? null : (
          <Button label={tr("history.oil.addLast")} icon="add-circle-outline" variant="secondary" onPress={() => setAdding("other")} />
        )
      ) : (
        <View style={{ gap: space.sm }}>
          <Txt variant="label" tone="muted">
            {tp("history.oil.entries", d.entries.length)}
          </Txt>
          {d.entries.map((e, i) => (
            <View
              key={e.recordId}
              style={{ flexDirection: "row", gap: space.md, paddingTop: i === 0 ? 0 : space.md, borderTopWidth: i === 0 ? 0 : 0.5, borderTopColor: t.border }}
            >
              {/* timeline dot + line */}
              <View style={{ alignItems: "center", width: 14, paddingTop: 5 }}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: i === 0 ? t.primary : t.inputBorder }} />
              </View>
              <View
                style={{ flex: 1, gap: 2 }}
                accessible
                accessibilityLabel={
                  e.costTnd !== null
                    ? tr("history.oil.entryA11yCost", { date: dateLongFr(e.date), km: km(e.km), cost: tnd(e.costTnd) })
                    : tr("history.oil.entryA11y", { date: dateLongFr(e.date), km: km(e.km) })
                }
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space.sm }}>
                  <Txt variant="bodyStrong">{dateLongFr(e.date)}</Txt>
                  {e.costTnd !== null ? (
                    <Txt variant="bodyStrong" style={{ fontVariant: ["tabular-nums"] }}>
                      {tnd(e.costTnd)}
                    </Txt>
                  ) : null}
                </View>
                <Txt variant="caption">
                  {e.kmSincePrevious === null
                    ? tr("history.oil.entryAt", { km: km(e.km) })
                    : e.monthsSincePrevious !== null
                      ? tr("history.oil.entryAtSinceMonths", { km: km(e.km), since: km(e.kmSincePrevious), months: monthsFr(e.monthsSincePrevious) })
                      : tr("history.oil.entryAtSince", { km: km(e.km), since: km(e.kmSincePrevious) })}
                </Txt>
                {e.alsoDone.length > 0 ? (
                  <Txt variant="caption" tone="muted">
                    {tr("history.oil.alsoDone", { items: e.alsoDone.join(", ") })}
                  </Txt>
                ) : null}
                {e.note ? (
                  <Txt variant="caption" tone="muted" style={{ fontStyle: "italic" }}>
                    « {e.note} »
                  </Txt>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tr("history.oil.deleteA11y", { date: dateLongFr(e.date) })}
                hitSlop={10}
                onPress={() => confirmDelete(e.recordId, e.date)}
                style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
              >
                <Ionicons name="trash-outline" size={18} color={t.muted} />
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {adding ? (
        <DoneSheet
          vehicleId={vehicleId}
          itemId={item.id}
          itemName={tr("history.oil.add")}
          intro={tr("history.oil.sheetIntro")}
          currentKm={mileageKm}
          initialWhen={adding}
          successText={tr("history.oil.saved")}
          onClose={() => setAdding(null)}
        />
      ) : null}
    </Card>
  );
}

function Header({ onAdd }: { onAdd?: () => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
      <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: t.primarySoft, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name="water-outline" size={22} color={t.primary} />
      </View>
      <Txt variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
        {tr("history.oil.title")}
      </Txt>
      {onAdd ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("history.oil.add")}
          onPress={onAdd}
          hitSlop={8}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            minHeight: 44,
            paddingHorizontal: space.md,
            borderRadius: radius.pill,
            backgroundColor: pressed ? t.primarySoft : "transparent",
          })}
        >
          <Ionicons name="add" size={20} color={t.primary} />
          <Txt tone="primary" style={{ fontFamily: font.semibold }}>
            {tr("history.oil.addShort")}
          </Txt>
        </Pressable>
      ) : null}
    </View>
  );
}
