"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { anexoBSchema, type AnexoBData } from "@/features/forms/schemas";
import { Form, inputClass } from "@/features/forms/components";
import { useAutosaveRecord } from "@/features/forms/use-autosave-record";
import { db } from "@/db/schema";
import { photographRepository } from "@/db/repositories";
import { savePhotograph } from "@/features/photographs/photograph-service";
import type { Photograph } from "@/domain/types";

export function AnexoBForm() {
  const [recordId] = useState(() => {
    if (typeof window !== "undefined") {
      const id = new URLSearchParams(window.location.search).get("id");
      if (id) return id;
    }
    return crypto.randomUUID();
  });
  const [section,setSection] = useState(0);
  const [photos,setPhotos] = useState<Photograph[]>([]);
  const [photoUrls,setPhotoUrls] = useState<Record<string,string>>({});
  const [message,setMessage] = useState("");
  const form = useForm<AnexoBData>({
    resolver:zodResolver(anexoBSchema),
    defaultValues:{condition:"natural",completionStatus:"draft"},
  });
  const watched=form.watch();
  const autosave=useAutosaveRecord("anexoB",{...watched,completionStatus:"draft"} as AnexoBData,()=>recordId);

  useEffect(() => {
    void db.anexoB.get(recordId).then((record)=>{if(record) form.reset(record.data as AnexoBData)});
    void photographRepository.getByRecordId(recordId).then(setPhotos);
  },[recordId,form]);

  useEffect(() => {
    const subscription=form.watch((data)=>{
      autosave.schedule({...data,completionStatus:data.completionStatus??"draft"} as AnexoBData);
    });
    return ()=>subscription.unsubscribe();
  },[autosave,form]);

  useEffect(() => {
    const urls:Record<string,string>={};
    photos.forEach((photo)=>{urls[photo.id]=URL.createObjectURL(photo.blob)});
    setPhotoUrls(urls);
    return ()=>Object.values(urls).forEach((url)=>URL.revokeObjectURL(url));
  },[photos]);

  async function addFiles(files: FileList|null) {
    if (!files?.length) return;
    const existing=await photographRepository.getByRecordId(recordId);
    for (const [index,file] of Array.from(files).entries()) {
      let latitude:number|undefined;
      let longitude:number|undefined;
      if (navigator.geolocation) {
        await new Promise<void>((resolve)=>{
          navigator.geolocation.getCurrentPosition(
            (position)=>{latitude=position.coords.latitude;longitude=position.coords.longitude;resolve()},
            ()=>resolve(),
            {enableHighAccuracy:true,timeout:5000,maximumAge:60000},
          );
        });
      }
      await savePhotograph({
        id:crypto.randomUUID(),
        recordId,
        originalName:file.name,
        order:existing.length+index,
        blob:file,
        mimeType:file.type,
        capturedAt:new Date().toISOString(),
        latitude,
        longitude,
      });
    }
    setPhotos(await photographRepository.getByRecordId(recordId));
  }

  async function removePhoto(id:string) {
    if (!window.confirm("Excluir esta fotografia?")) return;
    await photographRepository.delete(id);
    setPhotos(await photographRepository.getByRecordId(recordId));
  }

  async function complete() {
    const data={...form.getValues(),completionStatus:"completed" as const};
    await autosave.save(data);
    setMessage("Ficha concluida e salva neste aparelho.");
  }

  const sections=["Identificacao","Descricao","Acoes","Fotografias"];
  return (
    <Form title="Ficha individual da nascente" section={section} sections={sections} setSection={setSection} saveStatus={autosave.status} onComplete={complete}>
        <Form.Progress />
        <Form.Step index={0}>
          <Form.Section title="Identificacao da nascente degradada">
            <div className="grid gap-4 sm:grid-cols-2">
              <Form.Field label="Identificacao da nascente"><input className={inputClass} {...form.register("nascenteId")} /></Form.Field>
              <Form.Field label="Cor de identificacao (Item 6.4.19)" hint="A cor representa a condicao da nascente; o traco representa a temporalidade.">
                <select className={inputClass} {...form.register("condition")}><option value="">Selecione</option><option value="natural">Natural - verde</option><option value="antropizada">Antropizada - amarelo</option><option value="drenada">Drenada - azul claro</option><option value="represada">Represada - azul escuro</option><option value="aterada">Aterada - cinza</option><option value="drenada_confinada">Drenada confinada - magenta</option><option value="indefinida">Indefinida - vermelho claro</option></select>
              </Form.Field>
              <Form.Field label="Temporalidade"><select className={inputClass} {...form.register("temporalidade")}><option value="">Selecione</option><option value="perene">Perene</option><option value="intermitente">Intermitente</option></select></Form.Field>
              <Form.Field label="Data do cadastro"><input className={inputClass} type="date" {...form.register("dataCadastro")} /></Form.Field>
              <Form.Field label="Localizacao"><textarea className={inputClass} rows={3} {...form.register("localizacao")} /></Form.Field>
              <Form.Field label="Coordenadas geograficas"><input className={inputClass} {...form.register("coordenadas")} /></Form.Field>
              <Form.Field label="Sub-bacia"><input className={inputClass} {...form.register("subBacia")} /></Form.Field>
              <Form.Field label="Microbacia"><input className={inputClass} {...form.register("microBacia")} /></Form.Field>
              <Form.Field label="Altitude" hint="Unidade: metros."><input className={inputClass} type="number" step="0.1" {...form.register("altitude")} /></Form.Field>
            </div>
          </Form.Section>
        </Form.Step>
        <Form.Step index={1}>
          <Form.Section title="Descricao da nascente e do entorno">
            <Form.Field label="Descricao"><textarea className={inputClass} rows={8} {...form.register("descricao")} /></Form.Field>
          </Form.Section>
        </Form.Step>
        <Form.Step index={2}>
          <Form.Section title="Proposicao de acoes">
            <Form.Field label="Acoes para recuperacao, conservacao ou protecao"><textarea className={inputClass} rows={8} {...form.register("propostasAcoes")} /></Form.Field>
          </Form.Section>
        </Form.Step>
        <Form.Step index={3}>
          <Form.Section title="Fotografias" description="A imagem fica armazenada neste aparelho antes do envio para a nuvem.">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid min-h-20 place-items-center rounded-xl border-2 border-dashed border-teal-700 bg-teal-50 px-4 text-center font-bold text-teal-800">
                Tirar foto pela camera
                <input className="sr-only" type="file" accept="image/*" capture="environment" multiple onChange={(event)=>void addFiles(event.target.files)} />
              </label>
              <label className="grid min-h-20 place-items-center rounded-xl border-2 border-dashed border-teal-300 px-4 text-center font-bold text-slate-700">
                Selecionar da galeria
                <input className="sr-only" type="file" accept="image/*" multiple onChange={(event)=>void addFiles(event.target.files)} />
              </label>
            </div>
            {photos.length?(
              <div className="grid gap-4 sm:grid-cols-2">{[...photos].sort((a,b)=>(a.order??0)-(b.order??0)).map((photo,index)=>(
                <article key={photo.id} className="overflow-hidden rounded-xl border border-teal-100 bg-white">
                  {photoUrls[photo.id]?<img src={photoUrls[photo.id]} alt={`Fotografia ${index+1}`} className="h-56 w-full object-cover"/>:null}
                  <div className="flex items-center justify-between gap-3 p-3"><span className="truncate text-sm text-slate-600">{photo.originalName??`Fotografia ${index+1}`}</span><button type="button" className="min-h-11 rounded-lg border border-teal-300 px-3 font-bold text-teal-800" onClick={()=>void removePhoto(photo.id)}>Excluir</button></div>
                </article>
              ))}</div>
            ):<p className="text-sm text-slate-600">Nenhuma fotografia adicionada.</p>}
          </Form.Section>
        </Form.Step>
        <Form.Feedback message={message} />
        <Form.Actions />
      </Form>
  );
}
