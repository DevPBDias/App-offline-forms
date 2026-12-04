"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { anexoASchema, type AnexoAData } from "@/features/forms/schemas";
import {
  describeCompletionIssues,
  getAnexoACompletionIssues,
} from "@/features/forms/completion";
import { Form, inputClass } from "@/features/forms/components";
import { CroquiCanvas } from "@/features/forms/croqui-canvas";
import { useAutosaveRecord } from "@/features/forms/use-autosave-record";
import { loadRecordWithRemoteFallback } from "@/features/forms/load-record";
import Link from "next/link";
import { LoadingIndicator } from "@/components/loading-indicator";

const impactFields = [
  ["corAgua", "Cor da agua", ["Escura", "Clara", "Transparente"]],
  ["odor", "Odor", ["Forte", "Com odor", "Nao ha"]],
  ["lixoEntorno", "Lixo ao redor", ["Muito", "Pouco", "Nao ha"]],
  ["materiaisFlutuantes", "Materiais flutuantes", ["Muito", "Pouco", "Nao ha"]],
  ["espumas", "Espumas", ["Muito", "Pouco", "Nao ha"]],
  ["oleos", "Oleos", ["Muito", "Pouco", "Nao ha"]],
  ["esgoto", "Esgoto", ["Visivel", "Provavel", "Nao ha"]],
  [
    "vegetacao",
    "Vegetacao",
    ["Degradada ou ausente", "Alterada", "Bom estado"],
  ],
  ["usos", "Usos", ["Constante", "Esporadico", "Nao ha"]],
  ["acesso", "Acesso", ["Facil", "Dificil", "Sem acesso"]],
  [
    "equipamentosUrbanos",
    "Equipamentos urbanos e outras fontes",
    ["A menos de 50 m", "Entre 50 e 100 m", "A mais de 100 m"],
  ],
] as const;

export function classifyMacroscopicImpact(values: AnexoAData["impacto"]) {
  const keys = [
    "corAgua",
    "odor",
    "lixoEntorno",
    "materiaisFlutuantes",
    "espumas",
    "oleos",
    "esgoto",
    "vegetacao",
    "usos",
    "acesso",
    "equipamentosUrbanos",
  ] as const;
  const scores = keys.map((key) => values[key]);
  if (scores.length !== 11 || scores.some((value) => !value)) return null;
  const total = scores.reduce((sum, value) => sum + Number(value), 0);
  if (total >= 31) return { total, className: "A", grau: "Otimo" };
  if (total >= 28) return { total, className: "B", grau: "Bom" };
  if (total >= 25) return { total, className: "C", grau: "Razoavel" };
  if (total >= 22) return { total, className: "D", grau: "Ruim" };
  if (total <= 20) return { total, className: "E", grau: "Pessimo" };
  return {
    total,
    className: null,
    grau: "Sem classificacao oficial para 21 pontos",
  };
}

export function AnexoAForm() {
  const searchParams = useSearchParams();
  const requestedRecordId = searchParams.get("id") || null;
  return (
    <AnexoARecordForm
      key={requestedRecordId ?? "new"}
      requestedRecordId={requestedRecordId}
    />
  );
}

function AnexoARecordForm({
  requestedRecordId,
}: {
  requestedRecordId: string | null;
}) {
  const [newRecordId] = useState(() => crypto.randomUUID());
  const recordId = requestedRecordId ?? newRecordId;
  const [section, setSection] = useState(0);
  const [message, setMessage] = useState("");
  const [recordLoaded, setRecordLoaded] = useState(false);
  const [recordFound, setRecordFound] = useState(false);
  const requestedRecord = Boolean(requestedRecordId);
  const form = useForm<AnexoAData>({
    resolver: zodResolver(anexoASchema),
    defaultValues: { impacto: {}, usos: [], completionStatus: "draft" },
  });
  const watched = form.watch();
  const classificationResult = useMemo(
    () => classifyMacroscopicImpact(watched.impacto ?? {}),
    [watched.impacto],
  );
  const autosave = useAutosaveRecord(
    "anexoA",
    { ...watched, completionStatus: "draft" } as AnexoAData,
    () => recordId,
  );

  useEffect(() => {
    let active = true;
    void loadRecordWithRemoteFallback("anexoA", recordId).then((record) => {
      if (active && record) {
        const data = record.data as AnexoAData;
        form.reset({
          ...data,
          cpf: data.cpf?.trim() || data.cpfIncluido?.trim(),
          cpfIncluido: undefined,
        });
        setRecordFound(true);
      }
    }).catch(() => {
      if (active) setMessage("Não foi possível carregar o relatório salvo neste aparelho.");
    }).finally(() => {
      if (active) setRecordLoaded(true);
    });
    return () => { active = false; };
  }, [recordId, form]);

  useEffect(() => {
    if (!recordLoaded) return;
    const subscription = form.watch((data) => {
      autosave.schedule({
        ...data,
        completionStatus: "draft",
      } as AnexoAData);
    });
    return () => subscription.unsubscribe();
  }, [autosave, form, recordLoaded]);

  async function complete() {
    const data = form.getValues();
    if (!(await form.trigger())) {
      setMessage("Existem campos com formato invalido.");
      return false;
    }
    const issues = getAnexoACompletionIssues(data);
    if (issues.length) {
      setMessage(describeCompletionIssues(issues));
      setSection(issues[0].section);
      return false;
    }
    const completed = {
      ...data,
      cpf: data.cpf?.trim() || data.cpfIncluido?.trim(),
      cpfIncluido: undefined,
      completionStatus: "completed" as const,
    };
    if (!(await autosave.save(completed))) {
      setMessage("Falha ao salvar o formulário. Tente novamente.");
      return false;
    }
    setMessage("Formulario concluido e salvo neste aparelho.");
    return true;
  }

  const sections = [
    "Identificacao",
    "Caracterizacao",
    "Impacto ambiental",
    "Solo e entorno",
    "Croqui",
  ];
  if (!recordLoaded) return <LoadingIndicator label="Carregando relatório salvo..." className="mx-auto w-full max-w-5xl px-4 py-8" />;
  if (requestedRecord && !recordFound) return <main className="mx-auto w-full max-w-5xl px-4 py-8"><h1 className="text-lg font-bold text-slate-900">Relatório não encontrado</h1><p className="mt-2 text-sm text-slate-600">Não foi possível carregar os dados deste Anexo A no aparelho ou no Supabase.</p><Link href="/records" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-teal-700 px-4 font-bold text-white">Voltar aos registros</Link></main>;
  return (
    <Form
      title="Diagnóstico da nascente"
      section={section}
      sections={sections}
      setSection={setSection}
      saveStatus={autosave.status}
      onComplete={complete}
      nextHref="/forms/anexo-b"
    >
      <Form.Progress />
      <Form.Step index={0}>
        <Form.Section title="Identificacao">
          <div className="grid gap-4 sm:grid-cols-2">
            <Form.Field label="Data da avaliacao">
              <input
                className={inputClass}
                type="date"
                {...form.register("assessmentDate")}
              />
            </Form.Field>
            <Form.Field label="Nome do proprietario">
              <input className={inputClass} {...form.register("ownerName")} />
            </Form.Field>
            <Form.Field label="Telefone">
              <input
                className={inputClass}
                type="tel"
                {...form.register("phone")}
              />
            </Form.Field>
            <Form.Field
              label="E-mail"
              error={form.formState.errors.email?.message}
            >
              <input
                className={inputClass}
                type="email"
                {...form.register("email")}
              />
            </Form.Field>
            <Form.Field
              label="CPF"
              hint="Inclua o CPF para futuros cruzamentos de banco de dados."
            >
              <input
                className={inputClass}
                inputMode="numeric"
                {...form.register("cpf")}
              />
            </Form.Field>
            <Form.Field label="Bacia hidrografica">
              <input className={inputClass} {...form.register("watershed")} />
            </Form.Field>
            <Form.Field label="Sub-bacia hidrografica">
              <input
                className={inputClass}
                {...form.register("subWatershed")}
              />
            </Form.Field>
            <Form.Field label="Microbacia">
              <input
                className={inputClass}
                {...form.register("microWatershed")}
              />
            </Form.Field>
            <Form.Field label="Localizacao, endereco ou referencia">
              <textarea
                className={inputClass}
                rows={3}
                {...form.register("location")}
              />
            </Form.Field>
            <Form.Field
              label="Coordenadas geograficas (SIRGAS 2000)"
              hint="Informe latitude e longitude conforme a coleta em campo."
            >
              <input className={inputClass} {...form.register("coordinates")} />
            </Form.Field>
          </div>
        </Form.Section>
      </Form.Step>
      <Form.Step index={1}>
        <Form.Section title="Caracterizacao das nascentes degradadas">
          <div className="grid gap-4 sm:grid-cols-2">
            <Form.Field label="Protecao / cobertura vegetal">
              <select className={inputClass} {...form.register("protection")}>
                <option value="">Selecione</option>
                <option value="parcial">Parcial</option>
                <option value="sem_protecao">Sem protecao</option>
              </select>
            </Form.Field>
            <Form.Field label="Temporalidade / regime">
              <select
                className={inputClass}
                {...form.register("temporalidade")}
              >
                <option value="">Selecione</option>
                <option value="perene">Perene</option>
                <option value="intermitente">Intermitente</option>
              </select>
            </Form.Field>
            <Form.Field label="Forma">
              <select className={inputClass} {...form.register("forma")}>
                <option value="">Selecione</option>
                <option value="pontual">Pontual</option>
                <option value="difusa">Difusa</option>
                <option value="multipla">Multipla</option>
              </select>
            </Form.Field>
            <Form.Field label="Vazao">
              <select className={inputClass} {...form.register("vazao")}>
                <option value="">Selecione</option>
                <option value="pouca">Pouca (&lt; 2,0 L/s)</option>
                <option value="significativa">
                  Significativa (2,0 a 100,0 L/s)
                </option>
                <option value="grande">Grande (&gt; 100 L/s)</option>
              </select>
            </Form.Field>
            <Form.Field label="Aspecto">
              <select className={inputClass} {...form.register("aspecto")}>
                <option value="">Selecione</option>
                <option value="limpa">Limpa</option>
                <option value="poluida">Poluida</option>
                <option value="com_entulho">Com entulho</option>
              </select>
            </Form.Field>
            <Form.Field label="Condicao">
              <select className={inputClass} {...form.register("condicao")}>
                <option value="">Selecione</option>
                <option value="natural">Natural</option>
                <option value="natural_antropizada">Natural antropizada</option>
                <option value="represada">Represada</option>
                <option value="drenada">Drenada</option>
                <option value="drenada_confinada">Drenada confinada</option>
                <option value="aterada">Aterrada</option>
                <option value="outra">Outra categoria</option>
              </select>
            </Form.Field>
            <Form.Field label="Outra condicao nao relacionada">
              <input
                className={inputClass}
                {...form.register("outraCondicao")}
              />
            </Form.Field>
            <Form.Field label="Geomorfologia">
              <select
                className={inputClass}
                {...form.register("geomorfologia")}
              >
                <option value="">Selecione</option>
                <option value="canal">Canal</option>
                <option value="concavidade">Concavidade</option>
                <option value="duto">Duto</option>
                <option value="olhos_dagua">Olhos d&apos;agua</option>
                <option value="afloramento">Afloramento</option>
                <option value="cavidade">Cavidade</option>
                <option value="indefinida">Indefinida</option>
              </select>
            </Form.Field>
            <Form.Field label="Estrato vegetacional">
              <select
                className={inputClass}
                {...form.register("estratoVegetacional")}
              >
                <option value="">Selecione</option>
                <option value="herbaceo">Herbaceo</option>
                <option value="arbustivo">Arbustivo</option>
                <option value="arboreo">Arboreo</option>
                <option value="ausente">Ausente</option>
              </select>
            </Form.Field>
          </div>
          <fieldset className="mt-2 grid gap-2">
            <legend className="mb-2 font-bold">Usos</legend>
            {[
              ["afastamento_esgoto", "Afastamento de esgoto"],
              ["dessedentacao_animal", "Dessedentacao animal"],
              ["manutencao_corpo_hidrico", "Manutencao do corpo hidrico"],
              ["aquicultura", "Aquicultura"],
              ["harmonia_paisagistica", "Harmonia paisagistica"],
              ["recreacao_contato_primario", "Recreacao de contato primario"],
              ["consumo_humano", "Consumo humano"],
              ["irrigacao", "Irrigacao"],
              ["uso_domestico", "Uso domestico"],
              ["outro_uso", "Outro uso"],
            ].map(([value, label]) => (
              <Form.Choice key={value}>
                <input
                  type="checkbox"
                  value={value}
                  {...form.register("usos")}
                />
                {label}
              </Form.Choice>
            ))}
          </fieldset>
          <Form.Field label="Outros usos nao relacionados">
            <textarea
              className={inputClass}
              rows={2}
              {...form.register("outrosUsos")}
            />
          </Form.Field>
        </Form.Section>
      </Form.Step>
      <Form.Step index={2}>
        <Form.Section
          title="Indice de Impacto Ambiental Macroscopico"
          description="A classificacao oficial so aparece com os 11 parametros preenchidos."
        >
          <div className="grid gap-3">
            {impactFields.map(([key, label, options]) => (
              <fieldset
                key={key}
                className="rounded-xl border border-teal-100 p-3"
              >
                <legend className="px-1 text-sm font-bold">{label}</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {options.map((option, index) => (
                    <Form.Choice key={option}>
                      <input
                        type="radio"
                        value={String(index + 1)}
                        {...form.register(`impacto.${key}` as const)}
                      />
                      {option} ({index + 1})
                    </Form.Choice>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          {classificationResult ? (
            <div className="rounded-xl bg-teal-50 p-4">
              <strong>Somatorio: {classificationResult.total}</strong>
              {classificationResult.className ? (
                <p>
                  Classe {classificationResult.className} - Grau{" "}
                  {classificationResult.grau}
                </p>
              ) : (
                <p>{classificationResult.grau}</p>
              )}
            </div>
          ) : (
            <p className="text-sm font-semibold text-teal-800">
              Complete os 11 parametros para calcular a classificacao.
            </p>
          )}
        </Form.Section>
      </Form.Step>
      <Form.Step index={3}>
        <Form.Section title="Observacoes sobre caracteristicas fisicas">
          <div className="grid gap-4 sm:grid-cols-2">
            <Form.Field label="Declividade aproximada">
              <select className={inputClass} {...form.register("declividade")}>
                <option value="">Selecione</option>
                <option value="muito_alta">Muito alta (&gt;60)</option>
                <option value="alta">Alta (30-60)</option>
                <option value="media">Media (10-30)</option>
                <option value="baixa">Baixa (0-10)</option>
              </select>
            </Form.Field>
            <Form.Field label="Fertilidade aparente">
              <input
                className={inputClass}
                {...form.register("fertilidadeAparente")}
              />
            </Form.Field>
            <Form.Field label="Granulometria predominante">
              <input
                className={inputClass}
                {...form.register("granulometria")}
              />
            </Form.Field>
            <Form.Field label="Observacoes adicionais do solo">
              <textarea
                className={inputClass}
                rows={3}
                {...form.register("observacoesSolo")}
              />
            </Form.Field>
            <Form.Field label="Bioma">
              <input className={inputClass} {...form.register("bioma")} />
            </Form.Field>
            <Form.Field label="Condicoes da vegetacao">
              <textarea
                className={inputClass}
                rows={3}
                {...form.register("condicoesVegetacao")}
              />
            </Form.Field>
            <Form.Field label="Processos erosivos presentes">
              <textarea
                className={inputClass}
                rows={3}
                {...form.register("processosErosivos")}
              />
            </Form.Field>
            <Form.Field label="Descricao dos processos erosivos">
              <textarea
                className={inputClass}
                rows={3}
                {...form.register("descricaoErosao")}
              />
            </Form.Field>
            <Form.Field
              label="Presenca de lixo"
              hint="Detalhar materiais, quantidade, origem e frequencia."
            >
              <textarea
                className={inputClass}
                rows={3}
                {...form.register("lixo")}
              />
            </Form.Field>
            <Form.Field label="Lancamento de esgoto / efluentes">
              <input
                className={inputClass}
                {...form.register("lancamentoEsgoto")}
              />
            </Form.Field>
            <Form.Field label="Descricao">
              <textarea
                className={inputClass}
                rows={3}
                {...form.register("descricaoEsgoto")}
              />
            </Form.Field>
            <Form.Field label="Uso da terra em locais proximos">
              <input
                className={inputClass}
                {...form.register("usoTerraProximo")}
              />
            </Form.Field>
            <Form.Field label="Distancia da nascente (km)">
              <input
                className={inputClass}
                type="number"
                step="0.01"
                {...form.register("distanciaNascenteKm")}
              />
            </Form.Field>
            <Form.Field label="Descricao do uso da terra">
              <textarea
                className={inputClass}
                rows={3}
                {...form.register("descricaoUsoTerra")}
              />
            </Form.Field>
            <Form.Field label="Outras observacoes">
              <textarea
                className={inputClass}
                rows={4}
                {...form.register("outrasObservacoes")}
              />
            </Form.Field>
          </div>
        </Form.Section>
      </Form.Step>
      <Form.Step index={4}>
        <Form.Section
          title="Croqui da nascente e da area no entorno"
          description="Desenhe com o dedo ou caneta."
        >
          <CroquiCanvas
            value={form.watch("croqui")}
            onChange={(value) =>
              form.setValue("croqui", value, { shouldDirty: true })
            }
          />
        </Form.Section>
      </Form.Step>
      <Form.Feedback message={message} />
      <Form.Actions />
    </Form>
  );
}
