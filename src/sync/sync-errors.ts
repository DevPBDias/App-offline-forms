export class SyncConflictError extends Error {
  constructor(public readonly recordId: string) {
    super(`Conflito detectado no registro ${recordId}. Os dados locais foram preservados para resolucao.`);
    this.name = "SyncConflictError";
  }
}

export class SyncSessionChangedError extends Error {
  constructor() {
    super("A sessão mudou durante a sincronização.");
    this.name = "SyncSessionChangedError";
  }
}
