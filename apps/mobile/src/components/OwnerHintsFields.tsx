import { View } from "react-native";
import { DateField } from "@/components/DateField";
import { SelectField } from "@/components/SelectField";
import { Field } from "@/components/ui";
import { t as tr, type TKey } from "@/i18n";
import { space } from "@/lib/theme";
import type { OwnerHints, Vehicle } from "@/lib/types";
import { useCarCatalog } from "@/lib/vehicles";

const fold = (s: string | null | undefined) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .trim();

/** Stored fuel values (sent to the API, kept in French) and the label shown for each. */
const FUELS = ["Essence", "Diesel", "Hybride", "Électrique", "GPL"];
const FUEL_LABEL: Record<string, TKey> = {
  ESSENCE: "parts.fuel.essence",
  DIESEL: "parts.fuel.diesel",
  HYBRIDE: "parts.fuel.hybrid",
  ELECTRIQUE: "parts.fuel.electric",
  GPL: "parts.fuel.lpg",
};
const fuelLabel = (v: string) => {
  const key = FUEL_LABEL[fold(v)];
  return key ? tr(key) : v;
};

/** Make / model / type / first registration, as on the registration card (carte grise). */
export function OwnerHintsFields({ value, onChange }: { value: OwnerHints; onChange: (v: OwnerHints) => void }) {
  const catalog = useCarCatalog();
  const makes = catalog.data?.makes ?? [];
  const make = makes.find((m) => fold(m.name) === fold(value.make));
  const models = make?.models ?? [];

  return (
    <View style={{ gap: space.lg }}>
      <SelectField
        label={tr("parts.owner.make")}
        icon="business-outline"
        value={value.make ?? ""}
        options={makes.map((m) => m.name)}
        loading={catalog.isLoading}
        placeholder={tr("parts.owner.makePlaceholder")}
        onChange={(newMake) => {
          const list = makes.find((m) => fold(m.name) === fold(newMake))?.models ?? [];
          // Another make: the model chosen before no longer applies.
          const keepModel = fold(newMake) === fold(value.make) || list.some((m) => fold(m) === fold(value.model));
          onChange({ ...value, make: newMake, model: keepModel ? value.model : null });
        }}
      />
      <SelectField
        label={tr("parts.owner.model")}
        icon="car-outline"
        value={value.model ?? ""}
        options={models}
        placeholder={tr("parts.owner.modelPlaceholder")}
        disabled={!value.make}
        disabledHint={tr("parts.owner.modelDisabledHint")}
        helper={value.make && models.length === 0 ? tr("parts.owner.modelHelper") : undefined}
        onChange={(model) => onChange({ ...value, model })}
      />
      <Field
        label={tr("parts.owner.variant")}
        icon="barcode-outline"
        helper={tr("parts.owner.variantHelper")}
        value={value.variant ?? ""}
        onChangeText={(variant) => onChange({ ...value, variant })}
        placeholder="312PXG110 P2F"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={80}
        accessibilityHint={tr("parts.owner.variantA11yHint")}
      />
      <SelectField
        label={tr("parts.owner.fuel")}
        icon="water-outline"
        value={value.fuel ?? ""}
        options={FUELS}
        optionLabel={fuelLabel}
        placeholder={tr("parts.owner.fuelPlaceholder")}
        helper={tr("parts.owner.fuelHelper")}
        onChange={(fuel) => onChange({ ...value, fuel })}
      />
      <DateField
        label={tr("parts.owner.firstReg")}
        value={value.firstRegistration}
        onChange={(firstRegistration) => onChange({ ...value, firstRegistration })}
        helper={tr("parts.owner.firstRegHelper")}
      />
    </View>
  );
}

/**
 * Form values to start from: what the owner already typed, otherwise what
 * Robi found (written in capitals, like the card).
 */
export function prefillHints(v: Vehicle): OwnerHints {
  const up = (s: string | null | undefined) => (s && s.trim() ? s.trim().toUpperCase() : null);
  return {
    make: up(v.declared?.make) ?? up(v.profile?.make),
    model: up(v.declared?.model) ?? up(v.profile?.model),
    variant: up(v.declared?.variant),
    firstRegistration: v.declared?.firstRegistration ?? null,
    fuel: v.declared?.fuel ?? v.fuel ?? null,
  };
}

/** Drops empty strings so the API gets only what the owner filled in. */
export function cleanHints(h: OwnerHints): OwnerHints {
  const t = (s?: string | null) => (s && s.trim() ? s.trim() : undefined);
  return { make: t(h.make), model: t(h.model), variant: t(h.variant), firstRegistration: t(h.firstRegistration), fuel: t(h.fuel) };
}
