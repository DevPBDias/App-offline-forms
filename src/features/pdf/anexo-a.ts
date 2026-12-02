import type { AnexoARecord } from "@/domain/types";
import type { AnexoAData } from "@/features/forms/schemas";
import { PdfLayout } from "@/features/pdf/layout";
import { classifyMacroscopicImpact, formatLabel } from "@/features/pdf/utils";

const labels = {
  protection: { parcial: "Parcial", sem_protecao: "Sem protecao" },
  temporalidade: { perene: "Perene", intermitente: "Intermitente" },
  forma: { pontual: "Pontual", difusa: "Difusa", multipla: "Multipla" },
  vazao: { pouca: "Pouca (< 2,0 L/s)", significativa: "Significativa (2,0 a 100,0 L/s)", grande: "Grande (> 100 L/s)" },
  aspecto: { limpa: "Limpa", poluida: "Poluida", com_entulho: "Com entulho" },
  condicao: { natural: "Natural", natural_antropizada: "Natural antropizada", represada: "Represada", drenada: "Drenada", drenada_confinada: "Drenada confinada", aterada: "Aterada", outra: "Outra categoria" },
  geomorfologia: { canal: "Canal", concavidade: "Concavidade", duto: "Duto", olhos_dagua: "Olhos d'agua", afloramento: "Afloramento", cavidade: "Cavidade", indefinida: "Indefinida" },
  estrato: { herbaceo: "Herbaceo", arbustivo: "Arbustivo", arboreo: "Arboreo", ausente: "Ausente" },
  declividade: { muito_alta: "Muito alta (>60)", alta: "Alta (30-60)", media: "Media (10-30)", baixa: "Baixa (0-10)" },
};

export async function generateAnexoA(record: AnexoARecord) {
  const data = record.data as unknown as AnexoAData;
  const draft = data.completionStatus !== "completed";
  const layout = await PdfLayout.create("A", record.id);
  layout.title("FORMULARIO PARA CARACTERIZACAO E DIAGNOSTICO DAS NASCENTES", draft);

  layout.section("Identificacao");
  layout.fieldGrid([
    ["Data da avaliacao", data.assessmentDate],
    ["Nome do proprietario da area", data.ownerName],
    ["Telefone para contato", data.phone],
    ["E-mail", data.email],
    ["CPF", data.cpf],
    ["Bacia hidrografica", data.watershed],
    ["Sub-bacia hidrografica", data.subWatershed],
    ["Microbacia", data.microWatershed],
  ]);
  layout.field("Localizacao / Endereco / Referencia", data.location);
  layout.field("Coordenadas geograficas (SIRGAS 2000)", data.coordinates);

  layout.section("Caracterizacao das nascentes");
  layout.fieldGrid([
    ["Protecao / cobertura vegetal", formatLabel(data.protection, labels.protection)],
    ["Temporalidade / regime", formatLabel(data.temporalidade, labels.temporalidade)],
    ["Forma", formatLabel(data.forma, labels.forma)],
    ["Vazao", formatLabel(data.vazao, labels.vazao)],
    ["Aspecto", formatLabel(data.aspecto, labels.aspecto)],
    ["Condicao", formatLabel(data.condicao, labels.condicao)],
    ["Outra condicao", data.outraCondicao],
    ["Geomorfologia", formatLabel(data.geomorfologia, labels.geomorfologia)],
    ["Estrato vegetacional", formatLabel(data.estratoVegetacional, labels.estrato)],
  ]);
  layout.field("Usos", data.usos?.map((item) => String(item)).join(", "));
  layout.field("Outros usos nao relacionados", data.outrosUsos);

  layout.section("Indice de Impacto Ambiental Macroscopico");
  const names: Array<[string, keyof AnexoAData["impacto"]]> = [
    ["Cor da agua", "corAgua"], ["Odor", "odor"], ["Lixo ao redor", "lixoEntorno"],
    ["Materiais flutuantes", "materiaisFlutuantes"], ["Espumas", "espumas"], ["Oleos", "oleos"],
    ["Esgoto", "esgoto"], ["Vegetacao", "vegetacao"], ["Usos", "usos"], ["Acesso", "acesso"],
    ["Equipamentos urbanos e outras fontes de poluicao", "equipamentosUrbanos"],
  ];
  if (draft) {
    layout.section("Situacao do documento");
    const missingImpact = names.filter(([, key]) => !data.impacto?.[key]);
    layout.field("Pendencias", missingImpact.length
      ? `Parametros nao informados: ${missingImpact.map(([name]) => name).join(", ")}`
      : "Campos ainda nao marcados como concluidos");
  }
  const result = classifyMacroscopicImpact(data.impacto ?? {});
  layout.table(["Parametro", "Pontuacao"], names.map(([name, key]) => [name, data.impacto?.[key] ? `${data.impacto[key]} ponto(s)` : "Nao informado"]));
  if (result) {
    layout.field("Somatorio", result.total);
    layout.field("Valor encontrado e grau de protecao", result.classe ? `Classe ${result.classe} - Grau ${result.grau}` : result.grau);
  } else {
    layout.field("Somatorio", "Nao calculado - parametros incompletos");
    layout.field("Classificacao", "Nao disponivel enquanto houver parametros nao preenchidos");
  }

  layout.section("Observacoes sobre caracteristicas fisicas");
  layout.fieldGrid([
    ["Declividade aproximada", formatLabel(data.declividade, labels.declividade)],
    ["Fertilidade aparente", data.fertilidadeAparente],
    ["Granulometria predominante", data.granulometria],
    ["Bioma", data.bioma],
  ]);
  layout.field("Observacoes adicionais do solo", data.observacoesSolo);
  layout.field("Condicoes da vegetacao", data.condicoesVegetacao);
  layout.field("Processos erosivos presentes", data.processosErosivos);
  layout.field("Descricao", data.descricaoErosao);
  layout.field("Presenca de lixo", data.lixo);
  layout.field("Lancamento de esgoto / efluentes", data.lancamentoEsgoto);
  layout.field("Descricao do lancamento", data.descricaoEsgoto);
  layout.field("Uso da terra em locais proximos", data.usoTerraProximo);
  layout.field("Distancia da nascente (km)", data.distanciaNascenteKm);
  layout.field("Descricao do uso da terra", data.descricaoUsoTerra);
  layout.field("Outras observacoes", data.outrasObservacoes);
  layout.field("CPF incluido", data.cpfIncluido);

  if (data.croqui?.startsWith("data:image/png")) {
    layout.section("Croqui da nascente e da area no entorno");
    const bytes = Uint8Array.from(atob(data.croqui.split(",")[1]), (character) => character.charCodeAt(0));
    await layout.image(bytes, "Croqui desenhado no dispositivo", "image/png");
  } else {
    layout.section("Croqui da nascente e da area no entorno");
    layout.field("Croqui", "Nao informado");
  }

  layout.finish();
  return layout.pdf;
}
