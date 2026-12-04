import type { AnexoCRecord } from "@/domain/types";
import type { AnexoCData } from "@/features/forms/schemas";
import {
  assertRecordComplete,
  getAnexoCCompletionIssues,
} from "@/features/forms/completion";
import { PdfLayout } from "@/features/pdf/layout";
import { formatLabel } from "@/features/pdf/utils";

export async function generateAnexoC(record: AnexoCRecord) {
  const data = record.data as unknown as AnexoCData;
  assertRecordComplete(
    "Anexo C",
    data.completionStatus,
    getAnexoCCompletionIssues(data),
  );
  const layout = await PdfLayout.create("C", record.id);
  layout.title("AVALIACAO DAS PROPRIEDADES RURAIS", false);

  layout.section("Identificacao do produtor rural");
  layout.fieldGrid([
    ["Data da avaliacao", data.assessmentDate],
    ["Nome", data.nomeProdutor],
    ["CPF", data.cpfProdutor],
    ["Apelido", data.apelidoProdutor],
    ["Contato", data.contatoProdutor],
    ["Situacao", formatLabel(data.situacaoProdutor, { proprietario: "Proprietario", posseiro: "Posseiro", outra: "Outra situacao" })],
    ["Nome do proprietario", data.nomeProprietario],
    ["CPF do proprietario", data.cpfProprietario],
    ["Apelido do proprietario", data.apelidoProprietario],
    ["Contato do proprietario", data.contatoProprietario],
  ]);

  layout.section("Informacoes sobre o imovel rural");
  layout.fieldGrid([
    ["Municipio", data.municipio],
    ["Comunidade", data.comunidade],
    ["Nome da propriedade", data.nomePropriedade],
    ["Area", data.areaHa ? `${data.areaHa} ha` : undefined],
    ["N. pessoas residentes", data.numeroPessoas],
    ["Distancia da sede do municipio", data.distanciaSedeKm ? `${data.distanciaSedeKm} km` : undefined],
    ["Coordenadas da sede", data.coordenadasSede],
  ]);

  layout.section("Culturas desenvolvidas");
  layout.table(
    ["Tipo", "Area", "Rendimento por ha"],
    data.culturas?.length ? data.culturas.map((culture) => [
      culture.tipo ?? "Nao informado",
      culture.area ?? "Nao informado",
      culture.rendimentoHa ?? "Nao informado",
    ]) : [["Nao informado", "Nao informado", "Nao informado"]],
  );

  layout.section("Criacao de animais");
  layout.table(
    ["Tipo", "Numero de cabecas"],
    data.animais?.length ? data.animais.map((animal) => [animal.tipo ?? "Nao informado", animal.quantidade ?? "Nao informado"]) : [["Nao informado", "Nao informado"]],
  );

  layout.section("Outras atividades produtivas");
  layout.table(
    ["Tipo", "Descricao"],
    data.atividadesProdutivas?.length ? data.atividadesProdutivas.map((activity) => [activity.tipo ?? "Nao informado", activity.descricao ?? "Nao informado"]) : [["Nao informado", "Nao informado"]],
  );

  layout.section("Informacoes sobre o solo");
  layout.fieldGrid([
    ["Declividade media", data.declividadeMedia],
    ["Manejo de solo empregado", data.manejoSolo],
    ["Tipo de solo predominante", data.tipoSolo],
  ]);
  layout.field("Praticas conservacionistas utilizadas", data.praticasConservacionistas);

  layout.section("Informacoes ambientais", 110);
  layout.fieldGrid([
    ["Adubo - tipo", data.aduboTipo],
    ["Adubo - quantidade", data.aduboQuantidade],
    ["Adubo - periodicidade", data.aduboPeriodicidade],
    ["Defensivos - quais", data.defensivosQuais],
    ["Defensivos - quantidade", data.defensivosQuantidade],
    ["Defensivos - periodicidade", data.defensivosPeriodicidade],
  ]);
  layout.section("Outras informacoes");
  layout.field("Tipos de tratos culturais utilizados", data.tratosCulturais);
  layout.field("Irrigacao", data.irrigacao);

  layout.finish();
  return layout.pdf;
}
