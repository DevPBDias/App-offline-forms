"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { anexoBSchema, type AnexoBData } from "@/features/forms/schemas";
import {
  describeCompletionIssues,
  getAnexoBCompletionIssues,
} from "@/features/forms/completion";
import { Form, inputClass } from "@/features/forms/components";
import { useAutosaveRecord } from "@/features/forms/use-autosave-record";
import { photographRepository } from "@/db/repositories";
import { getLocalRecord } from "@/db/local-store";
import { db } from "@/db/schema";
import { loadRemotePhotographs, savePhotograph } from "@/features/photographs/photograph-service";
import type { Photograph } from "@/domain/types";
import { useAuth } from "@/features/auth/auth-provider";
import { loadRecordWithRemoteFallback } from "@/features/forms/load-record";
import Link from "next/link";
import { LoadingIndicator, LoadingSpinner } from "@/components/loading-indicator";

export function AnexoBForm() {
  const searchParams = useSearchParams();
  const requestedRecordId = searchParams.get("id") || null;
  return (
    <AnexoBRecordForm
      key={requestedRecordId ?? "new"}
      requestedRecordId={requestedRecordId}
    />
  );
}

function AnexoBRecordForm({
  requestedRecordId,
}: {
  requestedRecordId: string | null;
}) {
  const auth = useAuth();
  const [newRecordId] = useState(() => crypto.randomUUID());
  const recordId = requestedRecordId ?? newRecordId;
  const requestedRecord = Boolean(requestedRecordId);
  const [section,setSection] = useState(0);
  const [photos,setPhotos] = useState<Photograph[]>([]);
  const [photoOwnerId,setPhotoOwnerId] = useState<string | undefined>();
  const [photoUrls,setPhotoUrls] = useState<Record<string,string>>({});
  const [message,setMessage] = useState("");
  const [photoActivity,setPhotoActivity] = useState<string | null>(null);
  const [recordLoaded,setRecordLoaded] = useState(false);
  const [recordFound,setRecordFound] = useState(false);
  const form = useForm<AnexoBData>({
    resolver:zodResolver(anexoBSchema),
    defaultValues:{condition:"natural",completionStatus:"draft"},
  });
  const watched=form.watch();
  const autosave=useAutosaveRecord("anexoB",{...watched,completionStatus:"draft"} as AnexoBData,()=>recordId);

  useEffect(() => {
    let active = true;
    void (async () => {
      const record = await loadRecordWithRemoteFallback("anexoB", recordId);
      try { await loadRemotePhotographs(recordId); } catch { /* Keep using photos already cached on this device. */ }
      const savedPhotos = await photographRepository.getByRecordId(recordId);
      if (!active) return;
      if(record) { form.reset(record.data as AnexoBData); setPhotoOwnerId(record.ownerId); setRecordFound(true); }
      setPhotos(savedPhotos);
    })().catch(() => {
      if (active) setMessage("Não foi possível consultar os dados do relatório. Verifique a conexão e as permissões da conta e tente novamente.");
    }).finally(() => {
      if (active) setRecordLoaded(true);
    });
    return () => { active = false; };
  },[recordId,form]);

  useEffect(() => {
    if (!recordLoaded) return;
    const subscription=form.watch((data)=>{
      autosave.schedule({...data,completionStatus:"draft"} as AnexoBData);
    });
    return ()=>subscription.unsubscribe();
  },[autosave,form,recordLoaded]);

  useEffect(() => {
    const urls:Record<string,string>={};
    photos.forEach((photo)=>{urls[photo.id]=URL.createObjectURL(photo.blob)});
    setPhotoUrls(urls);
    return ()=>Object.values(urls).forEach((url)=>URL.revokeObjectURL(url));
  },[photos]);

  async function addFiles(files: FileList|null) {
    if (!files?.length || photoActivity) return;
    setPhotoActivity("adding");
    try {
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
          ownerId:photoOwnerId??(auth.status === "authenticated" ? auth.user.id : undefined),
          originalName:file.name,
          order:existing.length+index,
          blob:file,
          mimeType:file.type,
          capturedAt:new Date().toISOString(),
          latitude,
          longitude,
          actorId:auth.status === "authenticated" ? auth.user.id : undefined,
        });
      }
      setPhotos(await photographRepository.getByRecordId(recordId));
    } catch (error) {
      console.error("Falha ao salvar as fotografias neste aparelho.", error);
      setMessage("Não foi possível salvar as fotografias neste aparelho. Tente novamente.");
    } finally {
      setPhotoActivity(null);
    }
  }

  async function removePhoto(id:string) {
    if (!window.confirm("Excluir esta fotografia?")) return;
    if (photoActivity) return;
    setPhotoActivity(id);
    try {
      await photographRepository.delete(id, auth.status === "authenticated" ? auth.user.id : undefined);
      const remainingPhotos = await photographRepository.getByRecordId(recordId);
      setPhotos(remainingPhotos);
      const savedRecord = await getLocalRecord("anexoB", recordId);
      if (
        remainingPhotos.length === 0 &&
        (savedRecord?.data as AnexoBData | undefined)?.completionStatus === "completed" &&
        !(await autosave.save({
          ...form.getValues(),
          completionStatus: "draft",
        }))
      ) {
        setMessage("A fotografia foi removida, mas o rascunho não foi salvo.");
      }

    } catch (error) {
      console.error("Falha ao excluir a fotografia.", error);
      setMessage("Não foi possível excluir a fotografia. Tente novamente.");
    } finally {
      setPhotoActivity(null);
    }
  }

  async function updatePhotoCaption(id: string, caption: string) {
    const photo = photos.find((item) => item.id === id);
    if (!photo) return;
    const updated = { ...photo, caption };
    await savePhotograph({
      ...updated,
      ownerId: photoOwnerId ?? (auth.status === "authenticated" ? auth.user.id : undefined),
      actorId: auth.status === "authenticated" ? auth.user.id : undefined,
    });
    setPhotos((current) =>
      current.map((item) => (item.id === id ? updated : item)),
    );
  }

  function editPhotoCaption(id: string, caption: string) {
    setPhotos((current) =>
      current.map((item) => (item.id === id ? { ...item, caption } : item)),
    );
  }

  async function complete() {
    if (!(await form.trigger())) {
      setMessage("Existem campos com formato invalido.");
      return false;
    }
    const savedPhotos = await photographRepository.getByRecordId(recordId);
    const issues = getAnexoBCompletionIssues(form.getValues(), savedPhotos.length);
    if (issues.length) {
      setMessage(describeCompletionIssues(issues));
      setSection(issues[0].section);
      return false;
    }
    const data={...form.getValues(),completionStatus:"completed" as const};
    if (!(await autosave.save(data))) {
      setMessage("Falha ao salvar o formulário. Tente novamente.");
      return false;
    }
    setMessage("Ficha concluida e salva neste aparelho.");
    return true;
  }

  const sections=["Identificação","Descrição","Ações","Fotografias"];
  if (!recordLoaded) return <LoadingIndicator label="Carregando relatório salvo..." className="mx-auto w-full max-w-5xl px-4 py-8" />;
  if (requestedRecord && !recordFound) return <main className="mx-auto w-full max-w-5xl px-4 py-8"><h1 className="text-lg font-bold text-slate-900">{message ? "Falha ao carregar o relatório" : "Relatório não encontrado neste aparelho"}</h1><p className="mt-2 text-sm text-slate-600">{message || "Este Anexo B não está salvo neste aparelho nem disponível para sua conta no Supabase."}</p><Link href="/records" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-teal-700 px-4 font-bold text-white">Voltar aos registros</Link></main>;
  return (
    <Form title="Ficha individual da nascente" section={section} sections={sections} setSection={setSection} saveStatus={autosave.status} onComplete={complete} nextHref="/forms/anexo-c">
        <Form.Progress />
        <Form.Step index={0}>
          <Form.Section title="Identificação da nascente degradada">
            <div className="grid gap-4 sm:grid-cols-2">
              <Form.Field label="Identificação da nascente"><input className={inputClass} {...form.register("nascenteId")} /></Form.Field>
              <Form.Field label="Data do cadastro"><input className={inputClass} type="date" {...form.register("dataCadastro")} /></Form.Field>
              <Form.Field label="Localização"><textarea className={inputClass} rows={3} {...form.register("localizacao")} /></Form.Field>
              <Form.Field label="Coordenadas geográficas (SIRGAS 2000)" hint="Informe latitude e longitude no sistema SIRGAS 2000."><input className={inputClass} {...form.register("coordenadas")} /></Form.Field>
              <Form.Field label="Sub-bacia"><input className={inputClass} {...form.register("subBacia")} /></Form.Field>
              <Form.Field label="Microbacia"><input className={inputClass} {...form.register("microBacia")} /></Form.Field>
              <Form.Field label="Altitude" hint="Unidade: metros."><input className={inputClass} type="number" step="0.1" {...form.register("altitude")} /></Form.Field>
            </div>
          </Form.Section>
        </Form.Step>
        <Form.Step index={1}>
          <Form.Section title="Descrição da nascente e do entorno">
            <Form.Field label="Descrição"><textarea className={inputClass} rows={8} {...form.register("descricao")} /></Form.Field>
          </Form.Section>
        </Form.Step>
        <Form.Step index={2}>
          <Form.Section title="Proposição de ações">
            <Form.Field label="Ações para recuperação, conservação ou proteção"><textarea className={inputClass} rows={8} {...form.register("propostasAcoes")} /></Form.Field>
          </Form.Section>
        </Form.Step>
        <Form.Step index={3}>
          <Form.Section title="Fotografias" description="A imagem fica armazenada neste aparelho antes do envio para a nuvem.">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={`grid min-h-20 place-items-center rounded-xl border-2 border-dashed border-teal-700 bg-teal-50 px-4 text-center font-bold text-teal-800 ${photoActivity ? "opacity-60" : ""}`}>
                Tirar foto pela camera
                <input className="sr-only" type="file" accept="image/*" capture="environment" multiple disabled={Boolean(photoActivity)} onChange={(event)=>void addFiles(event.target.files)} />
              </label>
              <label className={`grid min-h-20 place-items-center rounded-xl border-2 border-dashed border-teal-300 px-4 text-center font-bold text-slate-700 ${photoActivity ? "opacity-60" : ""}`}>
                Selecionar da galeria
                <input className="sr-only" type="file" accept="image/*" multiple disabled={Boolean(photoActivity)} onChange={(event)=>void addFiles(event.target.files)} />
              </label>
            </div>
            {photoActivity === "adding" ? <LoadingIndicator label="Adicionando fotografias..." className="mt-3" /> : null}
            {photos.length?(
              <div className="grid gap-4 sm:grid-cols-2">{[...photos].sort((a,b)=>(a.order??0)-(b.order??0)).map((photo,index)=>(
                <article key={photo.id} className="overflow-hidden rounded-xl border border-teal-100 bg-white">
                  {photoUrls[photo.id]?<img src={photoUrls[photo.id]} alt={`Fotografia ${index+1}`} className="h-56 w-full object-cover"/>:null}
                  <div className="flex items-center justify-between gap-3 p-3"><span className="truncate text-sm text-slate-600">{photo.originalName??`Fotografia ${index+1}`}</span><button type="button" disabled={Boolean(photoActivity)} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-teal-300 px-3 font-bold text-teal-800 disabled:opacity-60" onClick={()=>void removePhoto(photo.id)}>{photoActivity === photo.id ? <><LoadingSpinner size="small" />Salvando...</> : "Excluir"}</button></div>
                  <div className="border-t border-teal-100 p-3">
                    <label className="grid gap-1 text-sm font-semibold text-slate-700">
                      Legenda (opcional)
                      <input
                        className={inputClass}
                        value={photo.caption ?? ""}
                        placeholder="Ex.: Vista geral da nascente"
                        onChange={(event) => editPhotoCaption(photo.id, event.target.value)}
                        onBlur={(event) => void updatePhotoCaption(photo.id, event.target.value)}
                      />
                    </label>
                  </div>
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
