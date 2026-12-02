---
name: offline-first
description: Orienta persistencia local Dexie, fila outbox, idempotencia, retry, sincronizacao e recuperacao deste PWA.
---

# Skill offline-first

## Quando utilizar

Use ao criar ou alterar banco local, armazenamento de fotos, fila de sincronizacao, status de registro, retry, backoff ou resolucao de falhas.

## Principios obrigatorios

- IndexedDB e Dexie sao a fonte operacional imediata da interface.
- Persistir o registro antes de marcar o status como pendente.
- Nao considerar uma operacao sincronizada sem confirmacao do servidor.
- Fotos sao blobs persistentes, nunca apenas URLs temporarias.
- O outbox deve sobreviver a fechamento e reabertura da aplicacao.
- Operacoes repetidas devem ser idempotentes.
- Dados e fotos precisam de etapas de sincronizacao coordenadas.
- Falha parcial deve permitir retomar somente o que falta.
- `navigator.onLine` e apenas um sinal auxiliar.

## Padroes recomendados

Manter estados claros: `local_only`, `pending`, `syncing`, `synced` e `error`.

Cada operacao da fila deve conter:

- UUID da operacao.
- Tipo da operacao.
- Identificador do registro.
- Data de criacao em UTC.
- Tentativas.
- Status.
- Ultimo erro.
- Dados necessarios.
- Identificador idempotente.

Usar backoff exponencial com limite e data da proxima tentativa. Registrar o erro sem esconder a falha. Confirmar o servidor e somente entao marcar como sincronizado.

Fotos podem seguir estados locais separados, como `pending_upload`, `uploaded` e `error_upload`. Preservar arquivos locais ate que o upload seja confirmado.

## Exemplos de verificacao

```text
Criar registro offline
Fechar e reabrir
Confirmar que dados e fotos permanecem
Restaurar conexao
Sincronizar duas vezes
Confirmar uma unica entidade no servidor
```

## Erros comuns a evitar

- Marcar sucesso quando a rede voltou mas o servidor nao confirmou.
- Remover o blob local apos iniciar o upload.
- Reexecutar todo o fluxo quando apenas uma foto falhou.
- Usar ID gerado pelo servidor como identificador principal offline.
- Executar sincronizacao dentro de componente visual.
- Prometer background sync continuo no iOS.

## Checklist de revisao

- O registro foi salvo no IndexedDB antes de qualquer tentativa remota?
- O processo sobrevive ao fechamento da aplicacao?
- A operacao possui UUID e chave idempotente?
- A falha de uma foto nao perde os dados nem as fotos restantes?
- Retry reusa o mesmo identificador remoto?
- O status exibido corresponde ao estado real?
- Nao se apaga dado local antes da confirmacao necessaria?

