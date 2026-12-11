import type { AnexoCRecord } from "@/domain/types";
import type { AnexoCData } from "@/features/forms/schemas";
import {
  assertRecordComplete,
  getAnexoCCompletionIssues,
} from "@/features/forms/completion";
import { PdfLayout } from "@/features/pdf/layout";
import { formatDateOnly, formatLabel } from "@/features/pdf/utils";

export async function generateAnexoC(record: AnexoCRecord) {
  const data = record.data as unknown as AnexoCData;
  assertRecordComplete(
    "Anexo C",
    data.completionStatus,
    getAnexoCCompletionIssues(data),
  );
  const layout = await PdfLayout.create("C", record.id, {
    showContinuationAnnex: false,
  });
  layout.title("AVALIAÇÃO DAS PROPRIEDADES RURAIS", false, 13, true);
  const assessmentDate = formatDateOnly(data.assessmentDate);
  if (assessmentDate) layout.rightAlignedText(assessmentDate);

  layout.plainSection("Identificação do produtor rural");
  layout.reportInlineFieldRows([
    [["Nome", data.nomeProdutor]],
    [["CPF", data.cpfProdutor]],
  ]);
  layout.reportInlineGridRows(
    [[
      ["Apelido", data.apelidoProdutor],
      ["Contato", data.contatoProdutor],
    ]],
    2,
  );
  layout.reportInlineFieldRows([
    [[
      "Proprietário/posseiro/outra situação",
      formatLabel(data.situacaoProdutor, {
        proprietario: "Proprietário",
        posseiro: "Posseiro",
        outra: "Outra situação",
      }),
    ]],
    [["Nome do proprietário", data.nomeProprietario]],
    [["CPF", data.cpfProprietario]],
  ]);
  layout.reportInlineGridRows(
    [[
      ["Apelido", data.apelidoProprietario],
      ["Contato", data.contatoProprietario],
    ]],
    2,
  );

  layout.leftSection("Informações sobre o imóvel rural");
  layout.reportInlineFieldRows([
    [["Município", data.municipio]],
    [["Comunidade", data.comunidade]],
    [["Nome da propriedade", data.nomePropriedade]],
    [["Distância da sede do município (km)", data.distanciaSedeKm]],
    [["Coordenadas da sede do imóvel", data.coordenadasSede]],
  ]);
  layout.reportInlineGridRows(
    [[
      ["Área (ha)", data.areaHa],
      ["Nº pessoas que residem", data.numeroPessoas],
    ]],
    2,
  );

  layout.leftSection("Culturas desenvolvidas");
  const cultures = data.culturas?.length
    ? data.culturas
    : [{ tipo: undefined, area: undefined, rendimentoHa: undefined }];
  layout.reportInlineGridRows(
    cultures.map((culture) => [
      ["Tipo", culture.tipo],
      ["Área", culture.area],
      ["Rendimento/ha", culture.rendimentoHa],
    ]),
    3,
  );

  layout.leftSection("Criação de animais");
  const animals = data.animais?.length
    ? data.animais
    : [{ tipo: undefined, quantidade: undefined }];
  layout.reportInlineGridRows(
    animals.map((animal) => [
      ["Tipo", animal.tipo],
      ["Nº cabeças", animal.quantidade],
    ]),
    2,
  );

  layout.leftSection("Outras atividades produtivas");
  const activities = data.atividadesProdutivas?.length
    ? data.atividadesProdutivas
    : [{ tipo: undefined, descricao: undefined }];
  activities.forEach((activity, index) => {
    layout.reportInlineFieldRows([
      [["Tipo", activity.tipo]],
      [["Descrição", activity.descricao]],
    ]);
    if (index < activities.length - 1) layout.verticalSpace();
  });

  layout.leftSection("Informações sobre o solo");
  layout.reportInlineFieldRows([
    [["Declividade média da área de plantio", data.declividadeMedia]],
    [["Manejo de solo empregado", data.manejoSolo]],
    [["Tipo de solo predominante", data.tipoSolo]],
    [[
      "Práticas conservacionistas utilizadas",
      data.praticasConservacionistas,
    ]],
  ]);
  layout.verticalSpace();

  layout.leftSection("Informações ambientais");
  layout.reportDashHeader("Aplicação de adubo");
  layout.reportInlineFieldRows([[["Tipo", data.aduboTipo]]]);
  layout.reportInlineGridRows(
    [[
      ["Quantidade", data.aduboQuantidade],
      ["Periodicidade", data.aduboPeriodicidade],
    ]],
    2,
  );
  layout.reportDashHeader("Defensivos agrícolas");
  layout.reportInlineFieldRows([[["Tipo", data.defensivosQuais]]]);
  layout.reportInlineGridRows(
    [[
      ["Quantidade", data.defensivosQuantidade],
      ["Periodicidade", data.defensivosPeriodicidade],
    ]],
    2,
  );

  layout.leftSection("Outras informações");
  layout.reportDashHeader("Tipos de tratos culturais utilizados");
  layout.reportInlineFieldRows([[["Descrição", data.tratosCulturais]]]);
  layout.reportInlineFieldRows([[["- Irrigação", data.irrigacao]]]);

  layout.finish();
  return layout.pdf;
}
