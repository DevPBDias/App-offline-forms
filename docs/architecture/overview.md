# Visao geral da arquitetura

## Estado implementado

A primeira fundacao executavel utiliza Next.js App Router, Supabase Auth, IndexedDB via Dexie e uma fila Outbox local. Os tres anexos possuem tabelas, repositorios e rotas independentes. Os campos oficiais dos formularios nao foram implementados nesta etapa.

## Limites

- Supabase e a fonte remota de confirmacao e autorizacao.
- IndexedDB e Dexie sao a fonte operacional imediata.
- Repositorios encapsulam o acesso ao banco local.
- O SyncService coordena tentativas sem depender exclusivamente de `navigator.onLine`.
- O Service Worker faz cache limitado do app shell e recursos estaticos; nao cacheia dados privados.
- RLS valida toda operacao remota por usuario.

## Estrutura

- `src/app`: rotas e layouts.
- `src/features`: autenticacao e dominios de funcionalidade.
- `src/domain`: contratos tipados dos registros.
- `src/db`: Dexie, schemas e repositorios.
- `src/sync`: fila e retry.
- `src/lib/supabase`: clientes browser e servidor.
- `src/components` e `src/hooks`: componentes e hooks compartilhados.
