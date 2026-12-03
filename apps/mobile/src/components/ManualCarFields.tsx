import { Ionicons } from "@expo/vector-icons";
import { View } from "react-native";
import { SelectField } from "@/components/SelectField";
import { Chip, Field, Segmented, Txt } from "@/components/ui";
import { t as tr, type TKey } from "@/i18n";
import { space, useTheme } from "@/lib/theme";
import type { Gearbox } from "@/lib/types";
import { useCarCatalog } from "@/lib/vehicles";

/**
 * A car added without its carte grise: the owner picks the make, the model,
 * the year and the fuel in lists (required), and the engine and gearbox if
 * known. Robi researches the rest from these.
 */

export interface ManualCar {
  make: string;
  model: string;
  year: string;
  fuel: string;
  engine: string;
  gearbox: Gearbox | null;
}

export const EMPTY_MANUAL_CAR: ManualCar = { make: "", model: "", year: "", fuel: "", engine: "", gearbox: null };

const THIS_YEAR = new Date().getFullYear();
/** Newest first: most cars on the road are recent. */
const YEARS = Array.from({ length: THIS_YEAR + 1 - 1980 }, (_, i) => String(THIS_YEAR - i));

/** Stored values (sent to the API, in French) and their labels. */
const FUELS: { value: string; key: TKey }[] = [
  { value: "Essence", key: "vehicle.fuel.essence" },
  { value: "Diesel", key: "vehicle.fuel.diesel" },
  { value: "Hybride", key: "vehicle.fuel.hybride" },
  { value: "Électrique", key: "vehicle.fuel.electrique" },
  { value: "GPL", key: "vehicle.fuel.gpl" },
];

const fold = (s: string | null | undefined) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .trim();

/** The year as a number, if it is one the list offers. */
export function manualYear(c: ManualCar): number | null {
  const y = Number(c.year.trim());
  return Number.isInteger(y) && y >= 1950 && y <= THIS_YEAR + 1 ? y : null;
}

/** Make, model, year and fuel are needed to find the car. */
export const manualReady = (c: ManualCar) => c.make.trim() !== "" && c.model.trim() !== "" && manualYear(c) !== null && c.fuel !== "";

export function ManualCarFields({ value, onChange }: { value: ManualCar; onChange: (v: ManualCar) => void }) {
  const t = useTheme();
  const catalog = useCarCatalog();
  const makes = catalog.data?.makes ?? [];
  const make = makes.find((m) => fold(m.name) === fold(value.make));
  const models = make?.models ?? [];

  return (
    <View style={{ gap: space.lg }}>
      <SelectField
        label={tr("screens.addVehicle.manual.make")}
        icon="business-outline"
        value={value.make}
        options={makes.map((m) => m.name)}
        loading={catalog.isLoading}
        placeholder={tr("parts.owner.makePlaceholder")}
        onChange={(newMake) => {
          const list = makes.find((m) => fold(m.name) === fold(newMake))?.models ?? [];
          // Another make: the model chosen before no longer applies.
          const keepModel = fold(newMake) === fold(value.make) || list.some((m) => fold(m) === fold(value.model));
          onChange({ ...value, make: newMake, model: keepModel ? value.model : "" });
        }}
      />
      <SelectField
        label={tr("screens.addVehicle.manual.model")}
        icon="car-outline"
        value={value.model}
        options={models}
        placeholder={tr("parts.owner.modelPlaceholder")}
        disabled={!value.make}
        disabledHint={tr("parts.owner.modelDisabledHint")}
        helper={value.make && models.length === 0 ? tr("parts.owner.modelHelper") : undefined}
        onChange={(model) => onChange({ ...value, model })}
      />
      <SelectField
        label={tr("screens.addVehicle.manual.year")}
        icon="calendar-outline"
        value={value.year}
        options={YEARS}
        placeholder={tr("screens.addVehicle.manual.yearPlaceholder")}
        onChange={(year) => onChange({ ...value, year })}
      />

      <View style={{ gap: space.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <Ionicons name="water-outline" size={18} color={t.primary} />
          <Txt variant="bodyStrong">{tr("screens.addVehicle.manual.fuel")}</Txt>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {FUELS.map((f) => (
            <Chip key={f.value} label={tr(f.key)} active={value.fuel === f.value} onPress={() => onChange({ ...value, fuel: f.value })} />
          ))}
        </View>
      </View>

      <View style={{ gap: space.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <Ionicons name="cog-outline" size={18} color={t.primary} />
          <Txt variant="bodyStrong">{tr("sell.gearbox.title")}</Txt>
        </View>
        <Segmented<Gearbox | "unknown">
          value={value.gearbox ?? "unknown"}
          onChange={(g) => onChange({ ...value, gearbox: g === "unknown" ? null : g })}
          options={[
            { value: "manual", label: tr("sell.gearbox.manual") },
            { value: "automatic", label: tr("sell.gearbox.automatic") },
            { value: "unknown", label: tr("screens.addVehicle.manual.dontKnow") },
          ]}
        />
      </View>

      <Field
        label={tr("screens.addVehicle.manual.engine")}
        icon="flash-outline"
        value={value.engine}
        onChangeText={(engine) => onChange({ ...value, engine })}
        placeholder={tr("screens.addVehicle.manual.enginePlaceholder")}
        helper={tr("screens.addVehicle.manual.engineHelper")}
        autoCorrect={false}
        maxLength={60}
      />
    </View>
  );
}
