"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { parseSaveRecordInput, planRecord, type SaveResult } from "@/lib/records";
import { loadWorkspace, WorkspaceError, writePlan } from "@/lib/workspace";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

async function isLocalRequest(): Promise<boolean> {
  const host = (await headers()).get("host") ?? "";
  const hostname = host.replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
  return LOCAL_HOSTS.has(hostname);
}

export async function saveRecord(input: unknown): Promise<SaveResult> {
  if (!(await isLocalRequest())) {
    return { ok: false, errors: ["Solo se puede guardar desde localhost."] };
  }

  const record = parseSaveRecordInput(input);
  if (!record) return { ok: false, errors: ["El registro enviado no tiene un formato válido."] };
  if (!record.privacyConfirmed) {
    return { ok: false, errors: ["Confirma que el registro no contiene información confidencial."] };
  }

  try {
    const plan = planRecord(record, await loadWorkspace());
    if (plan.errors.length > 0) return { ok: false, errors: plan.errors };

    await writePlan(plan.files);
    refresh();
    return {
      ok: true,
      files: plan.files.map(({ relativePath, mode }) => ({ relativePath, mode })),
    };
  } catch (error) {
    if (error instanceof WorkspaceError) return { ok: false, errors: [error.message] };
    console.error(error);
    return { ok: false, errors: ["No se pudo guardar el registro. No se ha modificado ningún archivo."] };
  }
}
