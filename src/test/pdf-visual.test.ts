import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { generateAnexoA } from "@/features/pdf/anexo-a";
import { generateAnexoB } from "@/features/pdf/anexo-b";
import { generateAnexoC } from "@/features/pdf/anexo-c";
import { generateCombinedPdf } from "@/features/pdf/service";
import { A4, margin } from "@/features/pdf/layout";
import type { AnexoARecord, AnexoBRecord, AnexoCRecord, Photograph } from "@/domain/types";
import { photographRepository } from "@/db/repositories";
import { fetchPdfLogo } from "@/test/pdf-assets";

const now = "2026-11-22T20:00:00.000Z";
const base = {
  ownerId: "00000000-0000-4000-8000-000000000001",
  schemaVersion: 1,
  syncStatus: "synced" as const,
  createdAt: now,
  updatedAt: now,
};

const fixtureCanvas = createCanvas(800, 600);
const fixtureContext = fixtureCanvas.getContext("2d");
fixtureContext.fillStyle = "#d8eee8";
fixtureContext.fillRect(0, 0, 800, 600);
fixtureContext.fillStyle = "#1f6f54";
fixtureContext.beginPath();
fixtureContext.ellipse(400, 470, 320, 130, 0, 0, Math.PI * 2);
fixtureContext.fill();
fixtureContext.fillStyle = "#5b3b20";
fixtureContext.fillRect(380, 250, 40, 220);
fixtureContext.fillStyle = "#2f7f4f";
fixtureContext.beginPath();
fixtureContext.arc(400, 210, 150, 0, Math.PI * 2);
fixtureContext.fill();
fixtureContext.fillStyle = "#0f3d35";
fixtureContext.font = "bold 42px sans-serif";
fixtureContext.fillText("Nascente - foto de teste", 160, 90);
const png = new Uint8Array(fixtureCanvas.toBuffer("image/png"));

async function saveAndInspect(name: string, pdf: { save(): Promise<Uint8Array>; getPageCount(): number }) {
  const bytes = await pdf.save();
  const outputDirectory = path.resolve(".test-results", "pdf");
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, name), bytes);

  const document = await getDocument({
    data: bytes.slice(),
    useSystemFonts: true,
    disableFontFace: true,
  }).promise;
  const pageCount = document.numPages;
  expect(pageCount).toBe(pdf.getPageCount());

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
    const page = await document.getPage(pageNumber);
    if (pageNumber === 1) {
      const operatorList = await page.getOperatorList();
      expect(
        operatorList.fnArray.filter(
          (operator) => operator === OPS.paintImageXObject,
        ).length,
      ).toBeGreaterThanOrEqual(2);
    }
    const text = await page.getTextContent();
    const textLength = text.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")
      .length;
    expect(textLength).toBeGreaterThan(10);

    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = createCanvas(viewport.width, viewport.height);
    await page.render({
      canvasContext: canvas.getContext("2d") as never,
      canvas: canvas as never,
      viewport,
    }).promise;
    await writeFile(
      path.join(outputDirectory, `${name}-pagina-${pageNumber}.png`),
      canvas.toBuffer("image/png"),
    );
  }

  return { bytes, pageCount };
}

async function getPageTextItems(bytes: Uint8Array, pageNumber: number) {
  const document = await getDocument({
    data: bytes.slice(),
    useSystemFonts: true,
    disableFontFace: true,
  }).promise;
  const page = await document.getPage(pageNumber);
  const content = await page.getTextContent();
  const textItems: Array<{ str: string; width: number; transform: number[] }> = [];
  for (const item of content.items) {
    if ("str" in item) {
      textItems.push({
        str: item.str,
        width: item.width,
        transform: item.transform,
      });
    }
  }
  return textItems;
}

describe("automated PDF visual artifacts", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchPdfLogo);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates representative Anexo A, B and C pages", async () => {
    const a: AnexoARecord = {
      ...base,
      id: "visual-a",
      data: {
        assessmentDate: "2026-11-22",
        ownerName: "Maria da Silva",
        phone: "(86) 99999-0000",
        email: "maria@example.test",
        cpf: "52998224725",
        watershed: "Bacia do Rio Parnaiba",
        subWatershed: "Sub-bacia teste",
        microWatershed: "Microbacia teste",
        location: "Comunidade Sao Jose, estrada municipal, ponto ao lado da igreja",
        coordinates: "Latitude -5.08921; Longitude -42.80161",
        protection: "parcial",
        temporalidade: "perene",
        forma: "difusa",
        vazao: "significativa",
        aspecto: "limpa",
        condicao: "natural",
        usos: ["dessedentacao_animal"],
        geomorfologia: "concavidade",
        estratoVegetacional: "arboreo",
        impacto: {
          corAgua: "3",
          odor: "3",
          lixoEntorno: "3",
          materiaisFlutuantes: "3",
          espumas: "3",
          oleos: "3",
          esgoto: "3",
          vegetacao: "3",
          usos: "3",
          acesso: "3",
          equipamentosUrbanos: "3",
        },
        declividade: "media",
        fertilidadeAparente: "Media",
        granulometria: "Franco-argilosa",
        observacoesSolo: "Solo com cobertura vegetal parcial.",
        bioma: "Cerrado",
        condicoesVegetacao: "Vegetacao nativa em regeneracao.",
        processosErosivos: "Presenca de sulcos leves.",
        descricaoErosao: "Sulcos observados a jusante da area de exsudacao.",
        lixo: "Poucos residuos domesticos.",
        lancamentoEsgoto: "Nao observado",
        descricaoEsgoto: "Nao se aplica.",
        usoTerraProximo: "Pastagem e pequenas lavouras",
        distanciaNascenteKm: "0.35",
        descricaoUsoTerra: "Pastagem e lavouras em pequenas propriedades.",
        outrasObservacoes: "Texto representativo com acentos: agua, erosao, protecao e propriedades.",
        croqui: `data:image/png;base64,${Buffer.from(png).toString("base64")}`,
        completionStatus: "completed",
      },
    };

    const b: AnexoBRecord = {
      ...base,
      id: "visual-b",
      data: {
        nascenteId: "NASC-2026-001",
        condition: "natural",
        temporalidade: "perene",
        dataCadastro: "2026-11-22",
        localizacao: "Comunidade São José",
        coordenadas: "SIRGAS 2000 -5.08921, -42.80161",
        subBacia: "Sub-bacia test",
        microBacia: "Microbacia test",
        altitude: "185",
        descricao: "Afloramento com vegetação densa no entorno.",
        propostasAcoes: "Cercar a área, controlar o acesso animal e recompor a vegetação.",
        completionStatus: "completed",
      },
    };

    const photographs: Photograph[] = Array.from({ length: 5 }, (_, index) => ({
      id: `visual-photo-${index + 1}`,
      recordId: b.id,
      originalName: `fotografia-${index + 1}.png`,
      order: index,
      blob: new Blob([png.slice().buffer], { type: "image/png" }),
      mimeType: "image/png",
      size: png.byteLength,
      capturedAt: now,
      uploadStatus: "uploaded",
    }));

    const c: AnexoCRecord = {
      ...base,
      id: "visual-c",
      data: {
        assessmentDate: "2026-11-22",
        nomeProdutor: "Joao da Silva",
        cpfProdutor: "52998224725",
        apelidoProdutor: "Joao",
        contatoProdutor: "(86) 98888-0000",
        situacaoProdutor: "proprietario",
        nomeProprietario: "Joao da Silva",
        cpfProprietario: "52998224725",
        municipio: "Teresina",
        comunidade: "Zona Rural",
        nomePropriedade: "Fazenda Sao Jose",
        areaHa: "18.5",
        numeroPessoas: "5",
        distanciaSedeKm: "22",
        coordenadasSede: "-5.08921, -42.80161",
        culturas: [
          { tipo: "Milho", area: "3.0 ha", rendimentoHa: "2.8 t/ha" },
          { tipo: "Feijao", area: "2.5 ha", rendimentoHa: "1.2 t/ha" },
        ],
        animais: [
          { tipo: "Bovinos", quantidade: "18" },
          { tipo: "Caprinos", quantidade: "12" },
        ],
        atividadesProdutivas: [
          { tipo: "Apicultura", descricao: "Cinco caixas para producao de mel." },
          { tipo: "Horticultura", descricao: "Cultivo de hortalias para consumo familiar." },
        ],
        declividadeMedia: "10 a 15%",
        manejoSolo: "Plantio direto",
        tipoSolo: "Latossolo",
        praticasConservacionistas: "Teracamento e faixa ciliar.",
        aduboTipo: "Organico",
        aduboQuantidade: "500 kg",
        aduboPeriodicidade: "Semestral",
        defensivosQuais: "Produto registrado",
        defensivosQuantidade: "Conforme recomendacao tecnica",
        defensivosPeriodicidade: "Quando necessario",
        tratosCulturais: "Capina manual e coroamento",
        irrigacao: "Gotejamento",
        completionStatus: "completed",
      },
    };

    const aPdf = await generateAnexoA(a);
    const bPdf = await generateAnexoB(b, photographs);
    const cPdf = await generateAnexoC(c);

    const [aResult, bResult, cResult] = await Promise.all([
      saveAndInspect("Anexo-A-visual.pdf", aPdf),
      saveAndInspect("Anexo-B-cinco-fotos.pdf", bPdf),
      saveAndInspect("Anexo-C-visual.pdf", cPdf),
    ]);

    const aPages = await Promise.all(
      Array.from({ length: aResult.pageCount }, (_, index) =>
        getPageTextItems(aResult.bytes, index + 1),
      ),
    );
    const aPageItems = aPages[0];
    const aAllItems = aPages.flat();
    const cPages = await Promise.all(
      Array.from({ length: cResult.pageCount }, (_, index) =>
        getPageTextItems(cResult.bytes, index + 1),
      ),
    );
    const cPageItems = cPages[0];
    const cAllItems = cPages.flat();
    const bPageOneItems = await getPageTextItems(bResult.bytes, 1);
    const bPageOneText = bPageOneItems.map((item) => item.str).join(" ");
    expect(bPageOneText).toContain("IDENTIFICAÇÃO DA NASCENTE DEGRADADA");
    expect(bPageOneText).not.toContain("Cor (item");
    expect(bPageOneText).not.toContain("Temporalidade");
    expect(bPageOneText).not.toMatch(/Registro\s+[a-z0-Z]/);
    const aTitle =
      "FORMULÁRIO PARA CARACTERIZAÇÃO E DIAGNÓSTICO DAS NASCENTES IDENTIFICADAS";
    expect(aPageItems.map((item) => item.str).join(" ")).toContain(aTitle);
    const aTitleItems = aPageItems.filter(
      (item) =>
        item.str.includes("FORMULÁRIO") ||
        item.str.includes("NASCENTES IDENTIFICADAS"),
    );
    expect(aTitleItems.length).toBeGreaterThan(1);
    expect(
      aTitleItems.every((item) => item.width <= A4.width - margin * 2),
    ).toBe(true);
    const aText = aAllItems.map((item) => item.str).join(" ");
    expect(aText).toContain("DATA DA AVALIAÇÃO");
    expect(aText).toContain("22/11/2026");
    expect(aText).toContain("DIAGNÓSTICO DAS NASCENTES IDENTIFICADAS");
    expect(aText).toContain("Nome do proprietário da área");
    expect(aText).toContain("Coordenadas geográficas (SIRGAS 2000)");
    expect(aText).toContain("CARACTERIZAÇÃO DAS NASCENTES DEGRADADAS");
    expect(aText).toContain("ÍNDICE DE IMPACTO AMBIENTAL MACROSCÓPICO");
    expect(aText).toContain("Parâmetro macroscópico");
    expect(aText).toContain("(X) Transparente");
    expect(aText).toContain("Entre 50 e 100 m");
    expect(aText).toContain("Somatório");
    expect(aText).toContain(
      "CLASSIFICAÇÃO DAS NASCENTES QUANTO AOS IMPACTOS MACROSCÓPICOS",
    );
    expect(aText).toContain("Valor encontrado");
    expect(aText).toContain("Grau de proteção");
    expect(aText).toContain("OBSERVAÇÕES SOBRE CARACTERÍSTICAS FÍSICAS");
    expect(aText).toContain("Fertilidade aparente");
    expect(aText).toContain("USO DA TERRA EM LOCAIS PRÓXIMOS");
    expect(
      aPages.slice(1).every(
        (page) => !page.some((item) => item.str === "ANEXO A"),
      ),
    ).toBe(true);
    const aDateHeader = aPageItems.find(
      (item) => item.str === "DATA DA AVALIAÇÃO",
    );
    const aDate = aPageItems.find((item) => item.str === "22/11/2026");
    const aDiagnosticHeading = aPageItems.find(
      (item) => item.str === "DIAGNÓSTICO DAS NASCENTES IDENTIFICADAS",
    );
    expect(aDateHeader).toBeDefined();
    expect(aDate).toBeDefined();
    expect(aDiagnosticHeading).toBeDefined();
    if (!aDateHeader || !aDate || !aDiagnosticHeading) {
      throw new Error("Data ou título do Anexo A não encontrado.");
    }
    expect(
      Math.abs(aDateHeader.transform[4] + aDateHeader.width - (A4.width - margin)),
    ).toBeLessThan(8);
    expect(
      Math.abs(aDate.transform[4] + aDate.width - (A4.width - margin)),
    ).toBeLessThan(8);
    expect(aDateHeader.transform[5]).toBeGreaterThan(aDate.transform[5]);
    expect(aDate.transform[5]).toBeGreaterThan(aDiagnosticHeading.transform[5]);
    const cropTypeLabel = cPageItems.find((item) => item.str === "Tipo:");
    const cropTypeValue = cPageItems.find((item) => item.str === "Milho");
    expect(cropTypeLabel).toBeDefined();
    expect(cropTypeValue).toBeDefined();
    if (!cropTypeLabel || !cropTypeValue) {
      throw new Error("Campo de cultura nao encontrado.");
    }
    expect(cropTypeLabel.transform[5]).toBeCloseTo(cropTypeValue.transform[5], 1);
    const assertGridRow = (
      items: Awaited<ReturnType<typeof getPageTextItems>>,
      labels: string[],
    ) => {
      const labelItems = labels.map((label) =>
        items.find((item) => item.str === label),
      );
      expect(labelItems.every(Boolean)).toBe(true);
      if (labelItems.some((item) => !item)) {
        throw new Error(`Campos do grid nao encontrados: ${labels.join(", ")}`);
      }
      const found = labelItems.filter(
        (item): item is NonNullable<typeof item> => Boolean(item),
      );
      expect(found.every((item) =>
        Math.abs(item.transform[5] - found[0].transform[5]) < 1,
      )).toBe(true);
      expect(found.every((item, index) =>
        index === 0 || item.transform[4] > found[index - 1].transform[4],
      )).toBe(true);
    };
    const assertGridRowOnAnyPage = (
      pages: Array<Awaited<ReturnType<typeof getPageTextItems>>>,
      labels: string[],
    ) => {
      const page = pages.find((items) => {
        const candidates = labels.map((label) =>
          items.filter((item) => item.str === label),
        );
        if (candidates.some((itemsForLabel) => itemsForLabel.length === 0)) {
          return false;
        }
        const findRow = (
          index: number,
          row: Array<(typeof items)[number]>,
        ): boolean => {
          if (index === candidates.length) {
            return (
              row.every(
                (item) => Math.abs(item.transform[5] - row[0].transform[5]) < 1,
              ) &&
              row.every(
                (item, itemIndex) =>
                  itemIndex === 0 ||
                  item.transform[4] > row[itemIndex - 1].transform[4],
              )
            );
          }
          return candidates[index].some((item) =>
            findRow(index + 1, [...row, item]),
          );
        };
        return findRow(0, []);
      });
      expect(page).toBeDefined();
      if (!page) throw new Error(`Linha de grid nao encontrada: ${labels.join(", ")}`);
    };
    assertGridRow(cPageItems, ["Apelido:", "Contato:"]);
    assertGridRow(cPageItems, ["Tipo:", "Área:", "Rendimento/ha:"]);
    assertGridRowOnAnyPage(cPages, ["Tipo:", "Nº cabeças:"]);
    assertGridRowOnAnyPage(cPages, ["Quantidade:", "Periodicidade:"]);
    expect(cPageItems.map((item) => item.str).join(" ")).toContain(
      "CULTURAS DESENVOLVIDAS",
    );
    const cText = cAllItems.map((item) => item.str).join(" ");
    expect(cText).toContain("CRIAÇÃO DE ANIMAIS");
    expect(cText).toContain("INFORMAÇÕES AMBIENTAIS");
    expect(cText).toContain("- Aplicação de adubo");
    expect(cText).toContain("- Defensivos agrícolas");
    expect(cText).toContain("OUTRAS INFORMAÇÕES");
    expect(cText).toContain("- Tipos de tratos culturais utilizados");
    expect(cText).toContain("- Irrigação:");
    expect(
      cPages.slice(1).every(
        (page) => !page.some((item) => item.str === "ANEXO C"),
      ),
    ).toBe(true);
    const producerHeading = cPageItems.find(
      (item) => item.str === "IDENTIFICAÇÃO DO PRODUTOR RURAL",
    );
    const propertyHeading = cPageItems.find(
      (item) => item.str === "INFORMAÇÕES SOBRE O IMÓVEL RURAL",
    );
    const reportTitle = cPageItems.find(
      (item) => item.str === "AVALIAÇÃO DAS PROPRIEDADES RURAIS",
    );
    const assessmentDate = cPageItems.find(
      (item) => item.str === "22/11/2026",
    );
    const animalHeading = cAllItems.find(
      (item) => item.str === "CRIAÇÃO DE ANIMAIS",
    );
    expect(producerHeading).toBeDefined();
    expect(propertyHeading).toBeDefined();
    expect(reportTitle).toBeDefined();
    expect(assessmentDate).toBeDefined();
    expect(animalHeading).toBeDefined();
    if (
      !producerHeading ||
      !propertyHeading ||
      !reportTitle ||
      !assessmentDate ||
      !animalHeading
    ) {
      throw new Error("Subtítulo do Anexo C não encontrado.");
    }
    expect(cPageItems.some((item) => item.str.includes("Data da avaliação"))).toBe(
      false,
    );
    expect(assessmentDate.transform[4] + assessmentDate.width).toBeCloseTo(
      A4.width - margin,
      1,
    );
    expect(reportTitle.transform[5]).toBeGreaterThan(assessmentDate.transform[5]);
    expect(assessmentDate.transform[5]).toBeGreaterThan(producerHeading.transform[5]);
    expect(producerHeading.transform[4]).toBeGreaterThan(margin);
    expect(propertyHeading.transform[4]).toBeCloseTo(margin, 0);
    expect(animalHeading.transform[4]).toBeCloseTo(margin, 0);

    for (const photograph of photographs) await photographRepository.put(photograph);
    const combined = await generateCombinedPdf([
      { kind: "anexo_a", record: a },
      { kind: "anexo_b", record: b },
      { kind: "anexo_c", record: c },
    ]);
    const combinedResult = await saveAndInspect("Anexos-A-B-C-completo.pdf", combined);

    expect(aResult.pageCount).toBeGreaterThan(0);
    expect(bResult.pageCount).toBeGreaterThanOrEqual(2);
    expect(cResult.pageCount).toBeGreaterThan(0);
    console.log("PDF visual page counts", {
      anexoA: aResult.pageCount,
      anexoB: bResult.pageCount,
      anexoC: cResult.pageCount,
      combined: combinedResult.pageCount,
    });
    expect(combinedResult.pageCount).toBeGreaterThanOrEqual(
      Math.max(aResult.pageCount, bResult.pageCount, cResult.pageCount),
    );
  }, 30_000);
});
