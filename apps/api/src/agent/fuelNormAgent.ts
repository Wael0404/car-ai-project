import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { config } from "../config.js";
import { fallbackParams } from "../lib/claude.js";
import { recordUsage } from "../lib/usage.js";

const client = new Anthropic({ maxRetries: 3 });

const NormSchema = z.object({
  officialL100: z.number().nullable().describe("Manufacturer combined consumption (L/100 km), null if unknown"),
  lowL100: z.number().describe("Lower end of the normal real-world consumption, L/100 km"),
  highL100: z.number().describe("Upper end of the normal real-world consumption, L/100 km"),
  confidence: z.enum(["high", "medium", "low"]),
});
export type AiNorm = z.infer<typeof NormSchema>;

export interface NormCar {
  make: string;
  model: string;
  generation: string | null;
  modelYear: number | null;
  engine: string | null;
  displacementL: number | null;
  powerHp: number | null;
  fuel: string;
  transmission: string | null;
  bodyType: string | null;
}

/**
 * Normal fuel consumption of one car version, from the model's knowledge
 * (no web search: one short, cheap call, done once per version and shared).
 */
export async function fuelNormFor(car: NormCar): Promise<AiNorm> {
  const lines = [
    `Voiture : ${car.make} ${car.model}${car.generation ? ` (${car.generation})` : ""}${car.modelYear ? `, ${car.modelYear}` : ""}`,
    `Moteur : ${[car.engine, car.displacementL ? `${car.displacementL} L` : null, car.powerHp ? `${car.powerHp} ch` : null].filter(Boolean).join(", ") || "inconnu"}`,
    `Carburant : ${car.fuel}`,
    car.transmission ? `Boîte : ${car.transmission}` : null,
    car.bodyType ? `Carrosserie : ${car.bodyType}` : null,
  ].filter(Boolean);
  const response = await client.beta.messages.parse({
    model: config.CLAUDE_FAST_MODEL,
    max_tokens: 3000,
    ...fallbackParams(config.CLAUDE_FAST_MODEL),
    output_config: { effort: "low", format: betaZodOutputFormat(NormSchema) },
    system: `Tu es un expert automobile. Donne la consommation de carburant de cette version précise :
- officialL100 : la consommation mixte annoncée par le constructeur (L/100 km), null si tu ne la connais pas ;
- lowL100 et highL100 : la fourchette NORMALE en conduite réelle mixte (ville et route) en Tunisie, voiture en bon état, climatisation utilisée l'été. Une voiture qui consomme dans cette fourchette est "dans les normes" ; au-dessus, il faut s'inquiéter (entretien, pneus, conduite). Fourchette réaliste, ni trop large ni trop étroite (écart d'environ 20 à 35 %).
Pour une voiture GPL, donne les litres de GPL. Pour une hybride, la consommation d'essence. Si la version est floue, raisonne sur le moteur indiqué et mets confidence "low".`,
    messages: [{ role: "user", content: lines.join("\n") }],
  });
  recordUsage("fuel-norm", config.CLAUDE_FAST_MODEL, [response.usage]);
  const out = response.parsed_output;
  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens" || !out) throw new Error(`Fuel norm failed (${response.stop_reason})`);
  return out;
}
