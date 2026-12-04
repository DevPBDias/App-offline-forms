import type { AnexoAData, AnexoBData, AnexoCData } from "@/features/forms/schemas";
import { validCpf } from "@/features/forms/cpf";

export type CompletionIssue = {
  field: string;
  section: number;
};

export function describeCompletionIssues(issues: CompletionIssue[]) {
  const fields = issues.slice(0, 4).map((issue) => issue.field);
  const remainder = issues.length - fields.length;
  return `Faltam ${issues.length} itens obrigatórios: ${fields.join(", ")}${remainder > 0 ? ` e mais ${remainder}` : ""}.`;
}

function requireText(
  issues: CompletionIssue[],
  value: string | undefined,
  field: string,
  section: number,
) {
  if (!value?.trim()) issues.push({ field, section });
}

export function getAnexoACompletionIssues(data: AnexoAData): CompletionIssue[] {
  const issues: CompletionIssue[] = [];
  const identificationFields: Array<[string | undefined, string]> = [
    [data.assessmentDate, "Data da avaliação"],
    [data.ownerName, "Nome do proprietário"],
    [data.phone, "Telefone"],
    [data.email, "E-mail"],
    [data.watershed, "Bacia hidrográfica"],
    [data.subWatershed, "Sub-bacia hidrográfica"],
    [data.microWatershed, "Microbacia"],
    [data.location, "Localização/endereço/referência"],
    [data.coordinates, "Coordenadas geográficas"],
  ];
  identificationFields.forEach(([value, field]) =>
    requireText(issues, value, field, 0),
  );

  const cpf = data.cpf?.trim() || data.cpfIncluido?.trim();
  if (!cpf) {
    issues.push({ field: "CPF", section: 0 });
  } else if (!validCpf(cpf)) {
    issues.push({ field: "CPF válido", section: 0 });
  }
  if (data.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
    issues.push({ field: "E-mail válido", section: 0 });
  }

  const characterizationFields: Array<[string | undefined, string]> = [
    [data.protection, "Proteção/cobertura vegetal"],
    [data.temporalidade, "Temporalidade/regime"],
    [data.forma, "Forma"],
    [data.vazao, "Vazão"],
    [data.aspecto, "Aspecto"],
    [data.condicao, "Condição"],
    [data.geomorfologia, "Geomorfologia"],
    [data.estratoVegetacional, "Estrato vegetacional"],
  ];
  characterizationFields.forEach(([value, field]) =>
    requireText(issues, value, field, 1),
  );
  if (data.condicao === "outra") {
    requireText(issues, data.outraCondicao, "Outra condição", 1);
  }
  if (data.usos?.includes("outro_uso")) {
    requireText(issues, data.outrosUsos, "Descrição de outros usos", 1);
  }

  const impactFields: Array<[string | undefined, string]> = [
    [data.impacto?.corAgua, "Cor da água"],
    [data.impacto?.odor, "Odor"],
    [data.impacto?.lixoEntorno, "Lixo ao redor"],
    [data.impacto?.materiaisFlutuantes, "Materiais flutuantes"],
    [data.impacto?.espumas, "Espumas"],
    [data.impacto?.oleos, "Óleos"],
    [data.impacto?.esgoto, "Esgoto"],
    [data.impacto?.vegetacao, "Vegetação"],
    [data.impacto?.usos, "Usos"],
    [data.impacto?.acesso, "Acesso"],
    [data.impacto?.equipamentosUrbanos, "Equipamentos urbanos/fontes de poluição"],
  ];
  impactFields.forEach(([value, field]) =>
    requireText(issues, value, field, 2),
  );

  const physicalFields: Array<[string | undefined, string]> = [
    [data.declividade, "Declividade aproximada"],
    [data.fertilidadeAparente, "Fertilidade aparente"],
    [data.granulometria, "Granulometria predominante"],
    [data.observacoesSolo, "Observações adicionais do solo"],
    [data.bioma, "Bioma"],
    [data.condicoesVegetacao, "Condições da vegetação"],
    [data.processosErosivos, "Processos erosivos presentes"],
    [data.descricaoErosao, "Descrição dos processos erosivos"],
    [data.lixo, "Presença de lixo"],
    [data.lancamentoEsgoto, "Lançamento de esgoto/efluentes"],
    [data.descricaoEsgoto, "Descrição do lançamento"],
    [data.usoTerraProximo, "Uso da terra em locais próximos"],
    [data.distanciaNascenteKm, "Distância da nascente"],
    [data.descricaoUsoTerra, "Descrição do uso da terra"],
    [data.outrasObservacoes, "Outras observações"],
  ];
  physicalFields.forEach(([value, field]) =>
    requireText(issues, value, field, 3),
  );
  const croquiPrefix = "data:image/png;base64,";
  if (!data.croqui?.startsWith(croquiPrefix) || data.croqui.length <= croquiPrefix.length) {
    issues.push({ field: "Croqui da nascente e do entorno", section: 4 });
  }

  return issues;
}

export function getAnexoBCompletionIssues(
  data: AnexoBData,
  photographCount: number,
): CompletionIssue[] {
  const issues: CompletionIssue[] = [];
  const identificationFields: Array<[string | undefined, string]> = [
    [data.nascenteId, "Identificação da nascente"],
    [data.dataCadastro, "Data do cadastro"],
    [data.localizacao, "Localização"],
  ];
  identificationFields.forEach(([value, field]) =>
    requireText(issues, value, field, 0),
  );
  requireText(issues, data.descricao, "Descrição da nascente e do entorno", 1);
  requireText(issues, data.propostasAcoes, "Proposição de ações", 2);
  if (photographCount < 1) {
    issues.push({ field: "Pelo menos uma fotografia", section: 3 });
  }
  return issues;
}

export function getAnexoCCompletionIssues(data: AnexoCData): CompletionIssue[] {
  const issues: CompletionIssue[] = [];
  const requiredFields: Array<[string | undefined, string, number]> = [
    [data.assessmentDate, "Data da avaliação", 0],
    [data.nomeProdutor, "Nome do produtor", 0],
    [data.municipio, "Município", 1],
    [data.nomePropriedade, "Nome da propriedade", 1],
  ];
  requiredFields.forEach(([value, field, section]) =>
    requireText(issues, value, field, section),
  );
  if (!data.cpfProdutor?.trim()) {
    issues.push({ field: "CPF do produtor", section: 0 });
  } else if (!validCpf(data.cpfProdutor)) {
    issues.push({ field: "CPF válido do produtor", section: 0 });
  }
  if (data.cpfProprietario?.trim() && !validCpf(data.cpfProprietario)) {
    issues.push({ field: "CPF válido do proprietário", section: 0 });
  }
  return issues;
}

export function assertRecordComplete(
  annex: string,
  completionStatus: string | undefined,
  issues: CompletionIssue[],
) {
  if (completionStatus === "completed" && issues.length === 0) return;
  const details = issues.length
    ? `Pendências: ${issues.map((issue) => issue.field).join(", ")}.`
    : "Marque o formulário como concluído antes de gerar o PDF.";
  throw new Error(`${annex} incompleto. ${details}`);
}
