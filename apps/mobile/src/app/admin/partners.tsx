import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Linking, RefreshControl, ScrollView, View } from "react-native";
import { serviceLabel } from "@/components/PartnerCard";
import { RequireAuth } from "@/components/RequireAuth";
import { Button, Card, Field, Pill, Segmented, Skeleton, Txt } from "@/components/ui";
import { GameBackground } from "@/components/game";
import { t as tr, type TKey } from "@/i18n";
import { api } from "@/lib/api";
import { dateLongFr } from "@/lib/format";
import { useAdminPartners, useUpdatePartner } from "@/lib/partners";
import { space, useTheme } from "@/lib/theme";
import type { AdminPartner, PartnerStatus } from "@/lib/types";

const TABS: PartnerStatus[] = ["pending", "approved", "paused", "rejected"];

/** The garage reads out a customer's coupon: was it shown in the app for this garage? */
function CouponCheck({ id }: { id: string }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const check = async () => {
    setBusy(true);
    try {
      const r = await api.adminCheckCoupon(id, code.trim());
      setResult(r.valid && r.firstShown ? tr("admin.p.couponValid", { date: dateLongFr(r.firstShown) }) : tr("admin.p.couponInvalid"));
    } catch (err) {
      setResult((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: space.sm }}>
      <Field label={tr("admin.p.coupon")} value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="ROBI-XXXXXX" maxLength={14} />
      <Button label={tr("admin.p.check")} icon="ticket-outline" variant="ghost" size="md" loading={busy} disabled={code.trim().length < 4} onPress={() => void check()} />
      {result ? <Txt variant="caption">{result}</Txt> : null}
    </View>
  );
}

function GarageCard({ g }: { g: AdminPartner }) {
  const t = useTheme();
  const update = useUpdatePartner();
  const set = (status: PartnerStatus) => update.mutate({ id: g.id, status });
  const l = g.leads30d;
  return (
    <Card style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <Txt variant="heading" style={{ flex: 1 }}>
          {g.name}
        </Txt>
        <Pill label={tr(`partners.status.${g.status}` as TKey)} tone={g.status === "approved" ? "success" : g.status === "pending" ? "warning" : "neutral"} />
      </View>
      <Txt variant="caption" tone="muted">
        {tr("admin.p.sent", { date: dateLongFr(g.createdAt) })}
        {g.contactName ? ` · ${g.contactName}` : ""}
      </Txt>
      <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
        <Ionicons name="pricetag" size={16} color={t.warning} />
        <Txt variant="bodyStrong" style={{ flex: 1, color: t.warning }}>
          {g.offer}
        </Txt>
      </View>
      <Txt>{`${g.address}, ${g.city}`}</Txt>
      {g.lat === null ? (
        <Txt variant="caption" tone="muted">
          {tr("admin.p.noPosition")}
        </Txt>
      ) : null}
      <Txt variant="caption">{g.services.map(serviceLabel).join(" · ")}</Txt>
      {g.hours ? <Txt variant="caption" tone="muted">{g.hours}</Txt> : null}
      {g.description ? <Txt variant="caption" tone="muted">{g.description}</Txt> : null}
      <Txt variant="caption" tone="muted">{`${g.phone}${g.whatsapp ? ` · WhatsApp ${g.whatsapp}` : ""}`}</Txt>
      {g.status === "approved" || g.leadsTotal > 0 ? (
        <Txt variant="caption">
          {`${tr("admin.p.leads", { n: g.leadsTotal })} · ${tr("admin.p.leads30", { call: l.call ?? 0, whatsapp: l.whatsapp ?? 0, route: l.route ?? 0, coupon: l.coupon ?? 0 })}`}
        </Txt>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <View style={{ flexGrow: 1 }}>
          <Button label={tr("admin.p.callGarage")} icon="call-outline" variant="ghost" size="md" onPress={() => void Linking.openURL(`tel:${g.phone}`)} />
        </View>
        {g.status !== "approved" ? (
          <View style={{ flexGrow: 1 }}>
            <Button label={g.status === "paused" ? tr("admin.p.resume") : tr("admin.p.approve")} icon="checkmark-circle" size="md" loading={update.isPending} onPress={() => set("approved")} />
          </View>
        ) : (
          <View style={{ flexGrow: 1 }}>
            <Button label={tr("admin.p.pause")} icon="pause-circle-outline" variant="secondary" size="md" loading={update.isPending} onPress={() => set("paused")} />
          </View>
        )}
        {g.status === "pending" ? (
          <View style={{ flexGrow: 1 }}>
            <Button label={tr("admin.p.reject")} icon="close-circle-outline" variant="danger" size="md" loading={update.isPending} onPress={() => set("rejected")} />
          </View>
        ) : null}
      </View>
      {g.status === "approved" ? <CouponCheck id={g.id} /> : null}
    </Card>
  );
}

/** The app owner approves the "Devenir partenaire" applications and follows the partners' contacts. */
function AdminPartners() {
  const t = useTheme();
  const [tab, setTab] = useState<PartnerStatus>("pending");
  const q = useAdminPartners(tab);
  const list = q.data?.garages ?? [];
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <GameBackground />
      <ScrollView
        contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={t.primary} />}
      >
        <Segmented value={tab} onChange={setTab} options={TABS.map((s) => ({ value: s, label: tr(`partners.status.${s}` as TKey) }))} />
        {q.isLoading ? (
          <Skeleton height={200} />
        ) : list.length === 0 ? (
          <Card>
            <Txt tone="muted">{q.error?.message ?? tr("admin.p.none")}</Txt>
          </Card>
        ) : (
          list.map((g) => <GarageCard key={g.id} g={g} />)
        )}
      </ScrollView>
    </View>
  );
}

export default function AdminPartnersScreen() {
  return (
    <RequireAuth>
      <AdminPartners />
    </RequireAuth>
  );
}
