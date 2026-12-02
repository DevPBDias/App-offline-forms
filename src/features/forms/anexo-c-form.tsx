"use client";

import { useEffect, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { anexoCSchema, type AnexoCData } from "@/features/forms/schemas";
import { Form, inputClass } from "@/features/forms/components";
import { useAutosaveRecord } from "@/features/forms/use-autosave-record";
import { db } from "@/db/schema";

export function validCpf(value:string) {
  const cpf=value.replace(/\D/g,"");
  if(!/^\d{11}$/.test(cpf)||/^(\d)\1+$/.test(cpf))return false;
  let soma=0;
  for(let i=0;i<9;i++)soma+=Number(cpf[i])*(10-i);
  let digito=11-(soma%11);
  if(digito>=10)digito=0;
  if(digito!==Number(cpf[9]))return false;
  soma=0;
  for(let i=0;i<10;i++)soma+=Number(cpf[i])*(11-i);
  digito=11-(soma%11);
  if(digito>=10)digito=0;
  return digito===Number(cpf[10]);
}

export function AnexoCForm() {
  const [recordId] = useState(()=>{
    if(typeof window!== "undefined"){
      const id=new URLSearchParams(window.location.search).get("id");
      if(id)return id;
    }
    return crypto.randomUUID();
  });
  const [section,setSection]=useState(0);
  const [message,setMessage]=useState("");
  const form=useForm<AnexoCData>({
    resolver:zodResolver(anexoCSchema),
    defaultValues:{
      culturas:[{id:crypto.randomUUID()}],
      animais:[{id:crypto.randomUUID()}],
      atividadesProdutivas:[{id:crypto.randomUUID()}],
      completionStatus:"draft",
    },
  });
  const culturas=useFieldArray({control:form.control,name:"culturas"});
  const animais=useFieldArray({control:form.control,name:"animais"});
  const atividades=useFieldArray({control:form.control,name:"atividadesProdutivas"});
  const watched=form.watch();
  const autosave=useAutosaveRecord("anexoC",{...watched,completionStatus:"draft"} as AnexoCData,()=>recordId);

  useEffect(()=>{
    void db.anexoC.get(recordId).then((record)=>{if(record)form.reset(record.data as AnexoCData)});
  },[recordId,form]);
  useEffect(()=>{
    const subscription=form.watch((data)=>autosave.schedule({...data,completionStatus:data.completionStatus??"draft"} as AnexoCData));
    return()=>subscription.unsubscribe();
  },[autosave,form]);

  async function complete(){
    const cpfProdutor=form.getValues("cpfProdutor");
    const cpfProprietario=form.getValues("cpfProprietario");
    if ((cpfProdutor && !validCpf(cpfProdutor)) || (cpfProprietario && !validCpf(cpfProprietario))) {
      setMessage("CPF invalido. Verifique os numeros informados.");
      setSection(0);
      return;
    }
    if(!(await form.trigger())){
      setMessage("Existem campos com formato invalido.");
      return;
    }
    const data={...form.getValues(),completionStatus:"completed" as const};
    await autosave.save(data);
    setMessage("Formulario concluido e salvo neste aparelho.");
  }

  const sections=["Produtor","Imovel","Culturas e animais","Atividades","Solo e irrigacao"];
  return (
    <Form title="Avaliação da propriedade rural" section={section} sections={sections} setSection={setSection} saveStatus={autosave.status} onComplete={complete}>
        <Form.Progress />
        <Form.Step index={0}>
          <Form.Section title="Identificacao do produtor rural">
            <div className="grid gap-4 sm:grid-cols-2">
              <Form.Field label="Data da avaliacao"><input className={inputClass} type="date" {...form.register("assessmentDate")} /></Form.Field>
              <Form.Field label="Nome"><input className={inputClass} {...form.register("nomeProdutor")} /></Form.Field>
              <Form.Field label="CPF"><input className={inputClass} inputMode="numeric" {...form.register("cpfProdutor")} /></Form.Field>
              <Form.Field label="Apelido"><input className={inputClass} {...form.register("apelidoProdutor")} /></Form.Field>
              <Form.Field label="Contato"><input className={inputClass} {...form.register("contatoProdutor")} /></Form.Field>
              <Form.Field label="Situacao"><select className={inputClass} {...form.register("situacaoProdutor")}><option value="">Selecione</option><option value="proprietario">Proprietario</option><option value="posseiro">Posseiro</option><option value="outra">Outra situacao</option></select></Form.Field>
              <Form.Field label="Nome do proprietario"><input className={inputClass} {...form.register("nomeProprietario")} /></Form.Field>
              <Form.Field label="CPF do proprietario"><input className={inputClass} inputMode="numeric" {...form.register("cpfProprietario")} /></Form.Field>
              <Form.Field label="Apelido do proprietario"><input className={inputClass} {...form.register("apelidoProprietario")} /></Form.Field>
              <Form.Field label="Contato do proprietario"><input className={inputClass} {...form.register("contatoProprietario")} /></Form.Field>
            </div>
          </Form.Section>
        </Form.Step>
        <Form.Step index={1}>
          <Form.Section title="Informacoes sobre o imovel rural">
            <div className="grid gap-4 sm:grid-cols-2">
              <Form.Field label="Municipio"><input className={inputClass} {...form.register("municipio")} /></Form.Field>
              <Form.Field label="Comunidade"><input className={inputClass} {...form.register("comunidade")} /></Form.Field>
              <Form.Field label="Nome da propriedade"><input className={inputClass} {...form.register("nomePropriedade")} /></Form.Field>
              <Form.Field label="Area (ha)" hint="Unidade: hectares."><input className={inputClass} type="number" step="0.01" {...form.register("areaHa")} /></Form.Field>
              <Form.Field label="Numero de pessoas que residem"><input className={inputClass} type="number" min="0" step="1" {...form.register("numeroPessoas")} /></Form.Field>
              <Form.Field label="Distancia da sede do municipio (km)"><input className={inputClass} type="number" step="0.1" {...form.register("distanciaSedeKm")} /></Form.Field>
              <Form.Field label="Coordenadas da sede do imovel"><input className={inputClass} {...form.register("coordenadasSede")} /></Form.Field>
            </div>
          </Form.Section>
        </Form.Step>
        <Form.Step index={2}>
          <>
            <Form.Repeater title="Culturas desenvolvidas" addLabel="Adicionar cultura" onAdd={() => culturas.append({ id: crypto.randomUUID() })}>
              {culturas.fields.map((field, index) => (
                <Form.RepeaterItem key={field.id} title="Cultura" index={index} columns={3} canRemove={culturas.fields.length > 1} onRemove={() => culturas.remove(index)}>
                  <Form.Field label="Tipo"><input className={inputClass} {...form.register(`culturas.${index}.tipo`)} /></Form.Field>
                  <Form.Field label="Área"><input className={inputClass} type="number" step="0.01" {...form.register(`culturas.${index}.area`)} /></Form.Field>
                  <Form.Field label="Rendimento por ha"><input className={inputClass} type="number" step="0.01" {...form.register(`culturas.${index}.rendimentoHa`)} /></Form.Field>
                </Form.RepeaterItem>
              ))}
            </Form.Repeater>
            <Form.Repeater title="Criação de animais" addLabel="Adicionar animal" onAdd={() => animais.append({ id: crypto.randomUUID() })}>
              {animais.fields.map((field, index) => (
                <Form.RepeaterItem key={field.id} title="Animal" index={index} canRemove={animais.fields.length > 1} onRemove={() => animais.remove(index)}>
                  <Form.Field label="Tipo"><input className={inputClass} {...form.register(`animais.${index}.tipo`)} /></Form.Field>
                  <Form.Field label="Número de cabeças"><input className={inputClass} type="number" min="0" step="1" {...form.register(`animais.${index}.quantidade`)} /></Form.Field>
                </Form.RepeaterItem>
              ))}
            </Form.Repeater>
          </>
        </Form.Step>
        <Form.Step index={3}>
          <Form.Repeater title="Outras atividades produtivas" addLabel="Adicionar atividade" onAdd={() => atividades.append({ id: crypto.randomUUID() })}>
            {atividades.fields.map((field, index) => (
              <Form.RepeaterItem key={field.id} title="Atividade" index={index} columns={1} canRemove={atividades.fields.length > 1} onRemove={() => atividades.remove(index)}>
                <Form.Field label="Tipo"><input className={inputClass} {...form.register(`atividadesProdutivas.${index}.tipo`)} /></Form.Field>
                <Form.Field label="Descrição"><textarea className={inputClass} rows={4} {...form.register(`atividadesProdutivas.${index}.descricao`)} /></Form.Field>
              </Form.RepeaterItem>
            ))}
          </Form.Repeater>
        </Form.Step>
        <Form.Step index={4}>
          <Form.Section title="Informacoes sobre o solo e ambientais">
            <div className="grid gap-4 sm:grid-cols-2">
              <Form.Field label="Declividade media da area de plantio"><input className={inputClass} {...form.register("declividadeMedia")} /></Form.Field>
              <Form.Field label="Manejo de solo empregado"><input className={inputClass} {...form.register("manejoSolo")} /></Form.Field>
              <Form.Field label="Tipo de solo predominante"><input className={inputClass} {...form.register("tipoSolo")} /></Form.Field>
              <Form.Field label="Praticas conservacionistas utilizadas"><textarea className={inputClass} rows={4} {...form.register("praticasConservacionistas")} /></Form.Field>
              <Form.Field label="Aplicacao de adubo - Tipo"><input className={inputClass} {...form.register("aduboTipo")} /></Form.Field>
              <Form.Field label="Quantidade"><input className={inputClass} {...form.register("aduboQuantidade")} /></Form.Field>
              <Form.Field label="Periodicidade"><input className={inputClass} {...form.register("aduboPeriodicidade")} /></Form.Field>
              <Form.Field label="Defensivos agricolas - quais"><textarea className={inputClass} rows={3} {...form.register("defensivosQuais")} /></Form.Field>
              <Form.Field label="Quantidade"><input className={inputClass} {...form.register("defensivosQuantidade")} /></Form.Field>
              <Form.Field label="Periodicidade"><input className={inputClass} {...form.register("defensivosPeriodicidade")} /></Form.Field>
              <Form.Field label="Tipos de tratos culturais utilizados"><textarea className={inputClass} rows={4} {...form.register("tratosCulturais")} /></Form.Field>
              <Form.Field label="Irrigacao"><textarea className={inputClass} rows={4} {...form.register("irrigacao")} /></Form.Field>
            </div>
          </Form.Section>
        </Form.Step>
        <Form.Feedback message={message} />
        <Form.Actions />
      </Form>
  );
}
