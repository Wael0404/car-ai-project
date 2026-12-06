import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { SERVICE_ICON, serviceLabel } from "@/components/PartnerCard";
import { RequireAuth } from "@/components/RequireAuth";
import { RobotGuide } from "@/components/Robot";
import { Button, Card, Chip, Field, Pill, Screen, SectionTitle, Txt } from "@/components/ui";
import { t as tr, type TKey } from "@/i18n";
import { ApiError } from "@/lib/api";
import { useApplyPartner, useMyApplications } from "@/lib/partners";
import { space, useTheme } from "@/lib/theme";
import { PARTNER_SERVICES, type PartnerService, type PartnerStatus } from "@/lib/types";

const STATUS_TONE: Record<PartnerStatus, "neutral" | "success" | "danger" | "warning"> = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
  paused: "neutral",
};

/** The applications this account already sent, with where they stand. */
function MyApplications() {
  const mine = useMyApplications();
  const list = mine.data?.applications ?? [];
  if (list.length === 0) return null;
  return (
    <>
      <SectionTitle>{tr("partners.apply.mine")}</SectionTitle>
      <Card style={{ gap: space.sm }}>
        {list.map((a) => (
          <View key={a.id} style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <Txt style={{ flex: 1 }} numberOfLines={1}>{`${a.name} · ${a.city}`}</Txt>
            <Pill label={tr(`partners.status.${a.status}` as TKey)} tone={STATUS_TONE[a.status]} />
          </View>
        ))}
      </Card>
    </>
  );
}

function ApplyForm() {
  const t = useTheme();
  const apply = useApplyPartner();
  const [f, setF] = useState({ name: "", contactName: "", phone: "", whatsapp: "", city: "", address: "", offer: "", hours: "", description: "" });
  const [services, setServices] = useState<PartnerService[]>([]);
  const [spot, setSpot] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const toggle = (s: PartnerService) => setServices((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]));

  /** The garage's position: the phone's, when the owner of the garage is there. */
  async function locateHere() {
    setLocating(true);
    setNote(null);
    try {
      const p = await Location.requestForegroundPermissionsAsync();
      if (!p.granted) throw new Error("denied");
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setSpot({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      setNote(tr("partners.apply.located"));
    } catch {
      setNote(tr("partners.apply.locateFailed"));
    } finally {
      setLocating(false);
    }
  }

  function send() {
    setError(null);
    const ok = f.name.trim().length >= 2 && f.phone.trim() && f.city.trim().length >= 2 && f.address.trim().length >= 3 && f.offer.trim().length >= 3 && services.length > 0;
    if (!ok) return setError(tr("partners.apply.fields"));
    const opt = (v: string) => (v.trim() ? v.trim() : undefined);
    apply.mutate(
      {
        name: f.name.trim(),
        contactName: opt(f.contactName),
        phone: f.phone.trim(),
        whatsapp: opt(f.whatsapp),
        city: f.city.trim(),
        address: f.address.trim(),
        // Outside Tunisia (a test far away): sent without a position.
        ...(spot && spot.lat >= 30 && spot.lat <= 38 && spot.lon >= 7 && spot.lon <= 12 ? spot : {}),
        services,
        offer: f.offer.trim(),
        hours: opt(f.hours),
        description: opt(f.description),
      },
      {
        onError: (err) =>
          setError(
            err instanceof ApiError && err.code === "PHONE"
              ? tr("partners.apply.phoneError")
              : err instanceof ApiError && err.code === "WHATSAPP"
                ? tr("partners.apply.whatsappError")
                : err instanceof ApiError && err.code === "TOO_MANY"
                  ? tr("partners.apply.tooMany")
                  : err instanceof ApiError && err.status === 400
                    ? tr("partners.apply.fields")
                    : err.message,
          ),
      },
    );
  }

  if (apply.isSuccess) {
    return (
      <Screen>
        <RobotGuide mood="celebrate" title={tr("partners.apply.sentTitle")}>
          {tr("partners.apply.sentText")}
        </RobotGuide>
        <Button label={tr("common.ok")} onPress={() => (router.canGoBack() ? router.back() : router.replace("/garage"))} />
        <MyApplications />
      </Screen>
    );
  }

  return (
    <Screen>
      <RobotGuide mood="happy" compact>
        {tr("partners.apply.intro")}
      </RobotGuide>
      <Field label={tr("partners.apply.name")} value={f.name} onChangeText={set("name")} icon="storefront-outline" maxLength={80} />
      <Field label={tr("partners.apply.contact")} value={f.contactName} onChangeText={set("contactName")} icon="person-outline" maxLength={80} />
      <Field label={tr("partners.apply.phone")} value={f.phone} onChangeText={set("phone")} icon="call-outline" keyboardType="phone-pad" maxLength={20} />
      <Field label={tr("partners.apply.whatsapp")} value={f.whatsapp} onChangeText={set("whatsapp")} icon="logo-whatsapp" keyboardType="phone-pad" maxLength={20} />
      <Field label={tr("partners.apply.city")} value={f.city} onChangeText={set("city")} icon="business-outline" maxLength={60} />
      <Field label={tr("partners.apply.address")} value={f.address} onChangeText={set("address")} icon="location-outline" maxLength={160} />
      <Button label={tr("partners.apply.here")} icon="locate-outline" variant="secondary" size="md" loading={locating} onPress={() => void locateHere()} />
      {note ? (
        <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
          <Ionicons name={spot ? "checkmark-circle" : "alert-circle-outline"} size={18} color={spot ? t.success : t.muted} />
          <Txt variant="caption" tone="muted" style={{ flex: 1 }}>
            {note}
          </Txt>
        </View>
      ) : null}

      <SectionTitle>{tr("partners.apply.services")}</SectionTitle>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {PARTNER_SERVICES.map((s) => (
          <Chip key={s} label={serviceLabel(s)} icon={SERVICE_ICON[s]} active={services.includes(s)} onPress={() => toggle(s)} />
        ))}
      </View>

      <Field label={tr("partners.apply.offer")} helper={tr("partners.apply.offerHint")} value={f.offer} onChangeText={set("offer")} icon="pricetag-outline" maxLength={120} />
      <Field label={tr("partners.apply.hours")} helper={tr("partners.apply.hoursHint")} value={f.hours} onChangeText={set("hours")} icon="time-outline" maxLength={120} />
      <Field label={tr("partners.apply.description")} value={f.description} onChangeText={set("description")} multiline maxLength={500} />

      {error ? <Txt tone="danger">{error}</Txt> : null}
      <Button label={tr("partners.apply.send")} icon="send" loading={apply.isPending} onPress={send} />
      <MyApplications />
    </Screen>
  );
}

export default function ApplyScreen() {
  return (
    <RequireAuth>
      <ApplyForm />
    </RequireAuth>
  );
}
