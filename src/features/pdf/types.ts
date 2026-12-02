import type { AnexoARecord, AnexoBRecord, AnexoCRecord } from "@/domain/types";

export type PdfRecord = AnexoARecord | AnexoBRecord | AnexoCRecord;

export type PdfAnnex = "A" | "B" | "C";
