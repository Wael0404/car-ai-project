import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Card, Txt, type IconName } from "@/components/ui";
import { t as tr, tp, type TKey } from "@/i18n";
import { font, radius, space, type, useTheme, gameFont } from "@/lib/theme";
import type { EquipmentKey, Gearbox } from "@/lib/types";

/** What decides which options make sense for this car. */
export interface CarTraits {
  year: number | null;
  fuel: string | null;
  bodyType: string | null;
}

const modern = (c: CarTraits, from: number) => c.year === null || c.year >= from;
const electric = (c: CarTraits) => /électrique|electrique|electric|rechargeable/i.test(c.fuel ?? "");
const petrol = (c: CarTraits) => /essence|petrol|gasoline/i.test(c.fuel ?? "");
const bigBody = (c: CarTraits) => ["suv", "pickup", "wagon", "van", "minivan"].includes(c.bodyType ?? "");

type Item = { key: EquipmentKey; when?: (c: CarTraits) => boolean };
type GroupKey = "comfort" | "multimedia" | "safety" | "exterior" | "electric" | "history";

/** Options grouped as buyers look for them; only those that fit this car are shown. */
const GROUPS: { key: GroupKey; icon: IconName; when?: (c: CarTraits) => boolean; items: Item[] }[] = [
  {
    key: "comfort",
    icon: "snow-outline",
    items: [
      { key: "ac" },
      { key: "auto_ac" },
      { key: "power_windows" },
      { key: "power_mirrors" },
      { key: "power_steering" },
      { key: "central_locking" },
      { key: "cruise" },
      { key: "keyless", when: (c) => modern(c, 2010) },
      { key: "leather" },
      { key: "heated_seats" },
      { key: "sunroof" },
    ],
  },
  {
    key: "multimedia",
    icon: "musical-notes-outline",
    items: [
      { key: "bluetooth" },
      { key: "touchscreen", when: (c) => modern(c, 2012) },
      { key: "gps" },
      { key: "carplay", when: (c) => modern(c, 2016) },
      { key: "usb" },
    ],
  },
  {
    key: "safety",
    icon: "shield-checkmark-outline",
    items: [
      { key: "abs" },
      { key: "airbags" },
      { key: "esp" },
      { key: "rear_sensors" },
      { key: "rear_camera", when: (c) => modern(c, 2012) },
      { key: "auto_lights" },
      { key: "rain_sensor" },
    ],
  },
  {
    key: "exterior",
    icon: "car-sport-outline",
    items: [
      { key: "alloy_wheels" },
      { key: "fog_lights" },
      { key: "led_lights" },
      { key: "tinted_windows" },
      { key: "roof_rails", when: bigBody },
      { key: "tow_bar" },
      { key: "awd", when: bigBody },
    ],
  },
  { key: "electric", icon: "flash-outline", when: electric, items: [{ key: "charge_cable" }, { key: "fast_charge" }] },
  {
    key: "history",
    icon: "ribbon-outline",
    items: [
      { key: "first_hand" },
      { key: "no_accident" },
      { key: "service_book" },
      { key: "inspection" },
      { key: "new_tires" },
      { key: "gpl", when: petrol },
    ],
  },
];

const ORDER = GROUPS.flatMap((g) => g.items.map((i) => i.key));
export const equipmentLabel = (key: EquipmentKey) => tr(`sell.eq.${key}` as TKey);
/** Electric cars have no gearbox choice. */
export const hasGearboxChoice = (c: CarTraits) => !electric(c);

/** "Manuelle 5 vitesses", "BVA", "EDC"... -> manual / automatic, else null. */
export function gearboxFromText(text: string | null | undefined): Gearbox | null {
  if (!text) return null;
  if (/auto|cvt|dct|dsg|edc|bva|robot|tiptronic|s-?tronic|steptronic/i.test(text)) return "automatic";
  if (/manu|bvm/i.test(text)) return "manual";
  return null;
}

function CheckChip({ label, checked, onPress, role }: { label: string; checked: boolean; onPress: () => void; role: "checkbox" | "radio" }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      hitSlop={4}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: 40,
        paddingStart: 10,
        paddingEnd: 12,
        borderRadius: radius.pill,
        borderWidth: 1.5,
        borderColor: checked ? t.primary : t.border,
        backgroundColor: checked ? t.primarySoft : t.card,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Ionicons
        name={role === "radio" ? (checked ? "radio-button-on" : "radio-button-off") : checked ? "checkbox" : "square-outline"}
        size={18}
        color={checked ? t.primary : t.muted}
      />
      <Text style={[type.caption, { color: checked ? t.primary : t.text, fontFamily: checked ? font.semibold : font.regular }]}>{label}</Text>
    </Pressable>
  );
}

/** "Boîte de vitesses": manual or automatic (none chosen yet is allowed). */
export function GearboxPicker({ value, onChange }: { value: Gearbox | null; onChange: (g: Gearbox) => void }) {
  return (
    <View style={{ gap: space.sm }}>
      <Txt variant="bodyStrong">{tr("sell.gearbox.title")}</Txt>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }} accessibilityRole="radiogroup">
        {(["manual", "automatic"] as const).map((g) => (
          <CheckChip key={g} role="radio" label={tr(`sell.gearbox.${g}`)} checked={value === g} onPress={() => onChange(g)} />
        ))}
      </View>
    </View>
  );
}

/**
 * Equipment and options as check boxes, in groups (comfort, multimedia,
 * safety...). Groups fold to keep the screen short; a group with ticked
 * boxes starts open.
 */
export function EquipmentPicker({ car, value, onChange }: { car: CarTraits; value: EquipmentKey[]; onChange: (keys: EquipmentKey[]) => void }) {
  const t = useTheme();
  const groups = GROUPS.filter((g) => !g.when || g.when(car)).map((g) => ({ ...g, items: g.items.filter((i) => !i.when || i.when(car)) }));
  const [open, setOpen] = useState<Set<GroupKey>>(
    () => new Set(groups.filter((g, i) => i === 0 || g.items.some((it) => value.includes(it.key))).map((g) => g.key)),
  );
  const toggle = (key: EquipmentKey) =>
    onChange(value.includes(key) ? value.filter((k) => k !== key) : [...value, key].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)));

  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm }}>
        <Txt variant="bodyStrong" style={{ flex: 1 }}>
          {tr("sell.eq.title")}
        </Txt>
        {value.length > 0 ? (
          <Txt variant="caption" tone="primary" style={{ fontFamily: font.semibold }}>
            {tp("sell.eq.count", value.length)}
          </Txt>
        ) : null}
      </View>
      <Txt variant="caption" tone="muted">
        {tr("sell.eq.hint")}
      </Txt>
      {groups.map((g) => {
        const isOpen = open.has(g.key);
        const ticked = g.items.filter((i) => value.includes(i.key)).length;
        return (
          <View key={g.key} style={{ borderRadius: radius.md, borderWidth: 1, borderColor: t.border, overflow: "hidden" }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              onPress={() => {
                const next = new Set(open);
                if (isOpen) next.delete(g.key);
                else next.add(g.key);
                setOpen(next);
              }}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: space.sm,
                padding: space.md,
                backgroundColor: pressed ? t.surface2 : t.card,
              })}
            >
              <Ionicons name={g.icon} size={18} color={t.primary} />
              <Txt variant="bodyStrong" style={{ flex: 1 }}>
                {tr(`sell.eq.group.${g.key}` as TKey)}
              </Txt>
              {ticked > 0 ? (
                <View style={{ minWidth: 24, paddingHorizontal: 7, paddingVertical: 1, borderRadius: radius.pill, backgroundColor: t.primary, alignItems: "center" }}>
                  <Text style={{ color: t.primaryText, fontFamily: gameFont.extrabold, fontSize: 12, lineHeight: 17 }}>{ticked}</Text>
                </View>
              ) : null}
              <Ionicons name={isOpen ? "chevron-up" : "chevron-down"} size={18} color={t.muted} />
            </Pressable>
            {isOpen ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, padding: space.md, paddingTop: 0, backgroundColor: t.card }}>
                {g.items.map((i) => (
                  <CheckChip key={i.key} role="checkbox" label={equipmentLabel(i.key)} checked={value.includes(i.key)} onPress={() => toggle(i.key)} />
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** The ticked options, as buyers see them. */
export function EquipmentList({ keys }: { keys: EquipmentKey[] }) {
  const t = useTheme();
  const known = keys.filter((k) => ORDER.includes(k)).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  if (known.length === 0) return null;
  return (
    <Card style={{ gap: space.sm }}>
      <Txt variant="heading">{tr("sell.eq.title")}</Txt>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {known.map((k) => (
          <View
            key={k}
            style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingStart: 8, paddingEnd: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: t.surface2 }}
          >
            <Ionicons name="checkmark-circle" size={15} color={t.success} />
            <Txt variant="caption">{equipmentLabel(k)}</Txt>
          </View>
        ))}
      </View>
    </Card>
  );
}
