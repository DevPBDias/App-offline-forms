import type { AnexoARecord } from "@/domain/types";
import type { AnexoAData } from "@/features/forms/schemas";
import {
  assertRecordComplete,
  getAnexoACompletionIssues,
} from "@/features/forms/completion";
import { PdfLayout } from "@/features/pdf/layout";
import {
  classifyMacroscopicImpact,
  formatDateOnly,
  formatLabel,
} from "@/features/pdf/utils";

const labels = {
  protection: { parcial: "Parcial", sem_protecao: "Sem proteção" },
  temporalidade: { perene: "Perene", intermitente: "Intermitente" },
  forma: { pontual: "Pontual", difusa: "Difusa", multipla: "Múltipla" },
  vazao: { pouca: "Pouca", significativa: "Significativa", grande: "Grande" },
  aspecto: { limpa: "Limpa", poluida: "Poluída", com_entulho: "Com entulho" },
  condicao: {
    natural: "Natural",
    natural_antropizada: "Natural antropizada",
    represada: "Represada",
    drenada: "Drenada",
    drenada_confinada: "Drenada confinada",
    aterada: "Aterrada",
    outra: "Outra categoria",
  },
  geomorfologia: {
    canal: "Canal",
    concavidade: "Concavidade",
    duto: "Duto",
    olhos_dagua: "Olho d’água",
    afloramento: "Afloramento",
    cavidade: "Cavidade",
    indefinida: "Indefinida",
  },
  estrato: {
    herbaceo: "Herbáceo",
    arbustivo: "Arbustivo",
    arboreo: "Arbóreo",
    ausente: "Ausente",
  },
  declividade: {
    muito_alta: "Muito alta (>60)",
    alta: "Alta (30-60)",
    media: "Média (10-30)",
    baixa: "Baixa (0-10)",
  },
  usos: {
    afastamento_esgoto: "Afastamento de esgoto",
    dessedentacao_animal: "Dessedentação animal",
    manutencao_corpo_hidrico: "Manutenção do corpo hídrico",
    aquicultura: "Aquicultura",
    harmonia_paisagistica: "Harmonia paisagística",
    recreacao_contato_primario: "Recreação de contato primário",
    consumo_humano: "Consumo humano",
    irrigacao: "Irrigação",
    uso_domestico: "Uso doméstico",
    outro_uso: "Outro uso",
  },
} satisfies Record<string, Record<string, string>>;

const impactCriteria: Array<{
  label: string;
  key: keyof AnexoAData["impacto"];
  options: [string, string, string];
}> = [
  {
    label: "Cor da água",
    key: "corAgua",
    options: ["Escura", "Clara", "Transparente"],
  },
  { label: "Odor", key: "odor", options: ["Forte", "Com odor", "Não há"] },
  {
    label: "Lixo ao redor",
    key: "lixoEntorno",
    options: ["Muito", "Pouco", "Não há"],
  },
  {
    label: "Materiais flutuantes (lixo na água)",
    key: "materiaisFlutuantes",
    options: ["Muito", "Pouco", "Não há"],
  },
  { label: "Espumas", key: "espumas", options: ["Muito", "Pouco", "Não há"] },
  { label: "Óleos", key: "oleos", options: ["Muito", "Pouco", "Não há"] },
  { label: "Esgoto", key: "esgoto", options: ["Visível", "Provável", "Não há"] },
  {
    label: "Vegetação",
    key: "vegetacao",
    options: ["Degradada ou ausente", "Alterada", "Bom estado"],
  },
  { label: "Usos", key: "usos", options: ["Constante", "Esporádico", "Não há"] },
  { label: "Acesso", key: "acesso", options: ["Fácil", "Difícil", "Sem acesso"] },
  {
    label: "Equipamentos urbanos e outras fontes de poluição",
    key: "equipamentosUrbanos",
    options: ["A menos de 50 m", "Entre 50 e 100 m", "A mais de 100 m"],
  },
];

export async function generateAnexoA(record: AnexoARecord) {
  const data = record.data as unknown as AnexoAData;
  assertRecordComplete(
    "Anexo A",
    data.completionStatus,
    getAnexoACompletionIssues(data),
  );
  const layout = await PdfLayout.create("A", record.id, {
    showContinuationAnnex: false,
  });
  layout.title(
    "FORMULÁRIO PARA CARACTERIZAÇÃO E DIAGNÓSTICO DAS NASCENTES IDENTIFICADAS",
    false,
    13,
    true,
  );
  layout.rightAlignedText("DATA DA AVALIAÇÃO", 11);
  layout.rightAlignedText(formatDateOnly(data.assessmentDate) ?? "Não informado");

  layout.plainSection("Diagnóstico das nascentes identificadas");
  layout.reportInlineFieldRows([
    [["Nome do proprietário da área", data.ownerName]],
  ]);
  layout.reportInlineGridRows(
    [[
      ["Telefone para contato", data.phone],
      ["E-mail", data.email],
    ]],
    2,
  );
  layout.reportInlineGridRows(
    [[
      ["CPF", data.cpf || data.cpfIncluido],
      ["Bacia hidrográfica", data.watershed],
    ]],
    2,
  );
  layout.reportInlineGridRows(
    [[
      ["Sub-bacia hidrográfica", data.subWatershed],
      ["Microbacia", data.microWatershed],
    ]],
    2,
  );
  layout.reportInlineFieldRows([
    [["Localização/Endereço/Referência", data.location]],
    [["Coordenadas geográficas (SIRGAS 2000)", data.coordinates]],
  ]);

  layout.leftSection("Caracterização das nascentes");
  layout.leftSection("Caracterização das nascentes degradadas");
  layout.reportInlineGridRows(
    [[
      [
        "Proteção/Cobertura vegetal",
        formatLabel(data.protection, labels.protection),
      ],
      [
        "Temporalidade/Regime",
        formatLabel(data.temporalidade, labels.temporalidade),
      ],
    ]],
    2,
  );
  layout.reportInlineGridRows(
    [[
      ["Forma", formatLabel(data.forma, labels.forma)],
      ["Vazão", formatLabel(data.vazao, labels.vazao)],
      ["Aspecto", formatLabel(data.aspecto, labels.aspecto)],
    ]],
    3,
  );
  layout.reportInlineFieldRows([
    [["Condição", formatLabel(data.condicao, labels.condicao)]],
    [["Outra condição não relacionada", data.outraCondicao]],
    [[
      "Usos",
      data.usos?.length
        ? data.usos.map((item) => formatLabel(item, labels.usos)).join(", ")
        : undefined,
    ]],
    [["Outros usos não relacionados", data.outrosUsos]],
  ]);
  layout.reportInlineGridRows(
    [[
      ["Geomorfologia", formatLabel(data.geomorfologia, labels.geomorfologia)],
      [
        "Estrato vegetacional",
        formatLabel(data.estratoVegetacional, labels.estrato),
      ],
    ]],
    2,
  );

  layout.leftSection("Índice de impacto ambiental macroscópico", 100);
  layout.reportInlineFieldRows([
    [[
      "Metodologia",
      "Índice de Impacto Ambiental Macroscópico para Nascentes",
    ]],
  ]);
  const result = classifyMacroscopicImpact(data.impacto ?? {});
  layout.table(
    ["Parâmetro macroscópico", "Ruim (1)", "Médio (2)", "Bom (3)"],
    impactCriteria.map(({ label, key, options }) => {
      const score = data.impacto?.[key];
      return [
        label,
        ...options.map((option, index) =>
          score === String(index + 1) ? `(X) ${option}` : option,
        ),
      ];
    }),
  );
  layout.rightAlignedText("Fonte: Adaptado de Gomes, Melo e Vale (2005)", 8);

  const scoreExpression = result
    ? `${impactCriteria
        .map(({ key }) => data.impacto?.[key] ?? "0")
        .join(" + ")} = ${result.total}`
    : "Não calculado — parâmetros incompletos";
  layout.reportInlineFieldRows([[["Somatório", scoreExpression]]]);
  layout.leftSection("Classificação das nascentes quanto aos impactos macroscópicos");
  layout.table(
    ["Classe", "Grau de proteção", "Pontuação"],
    [
      ["A", "Ótimo", "31–33"],
      ["B", "Bom", "28–30"],
      ["C", "Razoável", "25–27"],
      ["D", "Ruim", "22–24"],
      ["E", "Péssimo", "Abaixo de 21"],
    ],
  );
  layout.reportInlineGridRows(
    [[
      ["Valor encontrado", result?.total],
      [
        "Grau de proteção",
        result
          ? result.classe
            ? `Classe ${result.classe} — ${result.grau}`
            : result.grau
          : "Não disponível enquanto houver parâmetros não preenchidos",
      ],
    ]],
    2,
  );

  if (data.croqui?.startsWith("data:image/png")) {
    const bytes = Uint8Array.from(
      atob(data.croqui.split(",")[1]),
      (character) => character.charCodeAt(0),
    );
    layout.ensure(280);
    layout.leftSection("Croqui da nascente e da área no entorno");
    await layout.image(bytes, "image/png");
  } else {
    layout.leftSection("Croqui da nascente e da área no entorno");
    layout.reportInlineFieldRows([[["Croqui", "Não informado"]]]);
  }

  layout.leftSection("Observações sobre características físicas");
  layout.reportInlineFieldRows([
    [[
      "Declividade aproximada do terreno",
      formatLabel(data.declividade, labels.declividade),
    ]],
  ]);

  layout.leftSection("Características do solo");
  layout.reportInlineFieldRows([
    [["Fertilidade aparente", data.fertilidadeAparente]],
    [["Granulometria predominante", data.granulometria]],
    [["Observações adicionais", data.observacoesSolo]],
  ]);

  layout.leftSection("Vegetação");
  layout.reportInlineFieldRows([
    [["Bioma", data.bioma]],
    [["Condições", data.condicoesVegetacao]],
  ]);

  layout.leftSection("Processos erosivos presentes");
  layout.reportInlineFieldRows([
    [["Descrição", data.processosErosivos]],
    [["Detalhamento", data.descricaoErosao]],
  ]);
  layout.reportInlineFieldRows([
    [[
      "Presença de lixo (materiais, quantidade, origem e frequência)",
      data.lixo,
    ]],
    [
      ["Lançamento de esgoto/efluentes", data.lancamentoEsgoto],
      ["Descrição do lançamento", data.descricaoEsgoto],
    ],
  ]);

  layout.leftSection("Uso da terra em locais próximos", 104);
  layout.reportInlineFieldRows([
    [["Distância da nascente (km)", data.distanciaNascenteKm]],
    [["Descrição", data.usoTerraProximo]],
    [["Detalhamento", data.descricaoUsoTerra]],
    [["Outras observações", data.outrasObservacoes]],
  ]);

  layout.finish();
  return layout.pdf;
}
