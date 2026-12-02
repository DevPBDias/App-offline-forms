# Sincronizacao offline

## Outbox

Alteracoes locais sao persistidas no IndexedDB antes da criacao da operacao correspondente. A operacao contem UUID, chave idempotente, tipo, registro, payload, tentativas, status, erro e proxima tentativa.

O SyncService:

1. Busca operacoes pendentes ou falhas.
2. Respeita a data da proxima tentativa.
3. Tenta o transporte real.
4. Confirma no servidor antes de marcar registro como sincronizado.
5. Usa backoff exponencial limitado a 60 segundos.

`navigator.onLine` e usado apenas como sinal auxiliar na interface. O retry real e a retomada persistida nao dependem dele.

## Transporte Supabase implementado

O `SyncManager` retoma automaticamente a Outbox existente ao autenticar, ao voltar para primeiro plano, ao detectar evento `online` e a cada 30 segundos enquanto a aplicacao permanece aberta.

Os registros A, B e C usam `upsert` com UUID idempotente e confirmacao remota. Exclusoes registram a operacao local antes de serem enviadas. Fotografias usam Storage privado e metadados na tabela `photographs`.

## Conflitos

Antes de atualizar um registro, o transporte verifica `updated_at` no Supabase. Se o registro remoto estiver mais recente que a versao local, a operacao nao sobrescreve o servidor e marca o registro local como `error`. Os dados locais permanecem disponiveis para verificacao humana. O sistema nao aplica last-write-wins silencioso.
