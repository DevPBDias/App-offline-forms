import type { AnexoAData } from "@/features/forms/schemas";

export function classifyMacroscopicImpact(data: AnexoAData["impacto"]) {
  const keys = [
    "corAgua","odor","lixoEntorno","materiaisFlutuantes","espumas","oleos","esgoto",
    "vegetacao","usos","acesso","equipamentosUrbanos",
  ] as const;
  const values = keys.map((key) => data?.[key]);
  if (values.some((value) => !value)) return null;
  const total = values.reduce((sum, value) => sum + Number(value), 0);
  if (total >= 31) return { total, classe: "A", grau: "Ótimo" };
  if (total >= 28) return { total, classe: "B", grau: "Bom" };
  if (total >= 25) return { total, classe: "C", grau: "Razoável" };
  if (total >= 22) return { total, classe: "D", grau: "Ruim" };
  if (total <= 20) return { total, classe: "E", grau: "Péssimo" };
  return { total, classe: null, grau: "Sem classificação oficial para 21 pontos" };
}

export function formatLabel(value: unknown, labels: Record<string, string>) {
  if (!value) return "Não informado";
  return labels[String(value)] ?? String(value);
}

export function formatDateOnly(value?: string) {
  if (!value) return undefined;
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return dateParts ? `${dateParts[3]}/${dateParts[2]}/${dateParts[1]}` : value;
}
