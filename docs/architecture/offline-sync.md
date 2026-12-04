# Sincronizacao offline

## Outbox

Alteracoes locais e a operacao correspondente sao persistidas juntas no IndexedDB. A operacao contem UUID, chave idempotente, ator, tipo, registro, payload, tentativas, status, erro e proxima tentativa. Fotos e operacoes de upload tambem sao gravadas na mesma transacao.

Quando o cofre local esta ativo, o payload da outbox, os dados dos formularios e os dados/fotos sensiveis sao criptografados antes de persistir. O PIN desbloqueia a chave local; a chave nao extraivel e mantida no IndexedDB para restaurar o acesso apos reload ou reabertura, ate o logout explicito. O PIN nao substitui uma sessao Supabase.

O SyncService:

1. Recupera operacoes que ficaram em `syncing` por mais de cinco minutos.
2. Busca operacoes pendentes ou falhas e reivindica cada uma em transacao para evitar envios concorrentes.
3. Envia primeiro operacoes de formularios; upload de foto aguarda o formulario pai estar sincronizado e nao excluido.
4. Respeita a data da proxima tentativa e aplica backoff exponencial limitado a 60 segundos.
5. Confirma no servidor antes de marcar registro como sincronizado ou remover localmente uma foto excluida.
6. Separa conflitos de falhas temporarias; conflitos nao sao reenviados automaticamente.

`navigator.onLine` e usado apenas como sinal auxiliar na interface. O retry real e a retomada persistida nao dependem dele.

Se a conta Supabase mudar durante uma sincronizacao, o transporte interrompe a operacao sem consumir uma tentativa. Cada transporte tambem fica vinculado ao usuario que iniciou aquela execucao.

## Transporte Supabase implementado

O `SyncManager` retoma automaticamente a Outbox apenas com uma sessao Supabase autenticada e cofre desbloqueado, ao voltar para primeiro plano, ao detectar evento `online` e a cada 30 segundos enquanto a aplicacao permanece aberta. Acesso local por PIN nao chama o transporte remoto.

Os registros A, B e C usam `upsert` com UUID idempotente e confirmacao remota. Exclusoes registram a operacao local antes de serem enviadas. Fotografias usam Storage privado e metadados na tabela `photographs`; a exclusao offline enfileira uma operacao idempotente por foto e preserva o Blob ate a confirmacao remota.

## Direcao por perfil

Usuarios comuns enviam somente operacoes atribuidas a sua conta (e, para operacoes antigas sem ator, somente quando o proprietario local e a propria conta) e recebem os registros associados ao proprio `owner_id`. A consulta tambem aplica esse filtro explicitamente; RLS continua sendo a autorizacao final no Supabase.

Administradores recebem registros A, B e C autorizados pelas policies RLS e os salvam no IndexedDB. Tambem podem enviar edicoes feitas na propria conta: o ator da operacao precisa ser explicitamente o administrador autenticado, e o `owner_id` original do formulario e preservado no Supabase. Operacoes antigas sem ator sao ignoradas pelo administrador para evitar enviar a fila de outra pessoa em dispositivo compartilhado. A leitura e paginada. Registros locais pendentes, em erro ou mais recentes que a versao remota nao sao sobrescritos durante a importacao.

Upload de formulario e fotos nao e uma transacao remota unica. A foto so e enviada depois da confirmacao do formulario pai; falhas parciais deixam o Blob e a operacao na fila para retry. Exclusoes de formulario e de cada foto tambem sao confirmadas separadamente, portanto podem ficar parcialmente concluidas enquanto houver falhas de rede.

## Conflitos

Antes de atualizar um registro, o transporte verifica `updated_at` no Supabase. Se o registro remoto estiver mais recente que a versao local, a operacao nao sobrescreve o servidor e marca o registro local como `error`. Os dados locais permanecem disponiveis para verificacao humana. O sistema nao aplica last-write-wins silencioso.

Falhas que atingem o limite de tentativas podem ser retomadas manualmente na tela Registros. Conflitos ficam identificados separadamente e exigem que o usuario confira o formulario e salve uma nova versao antes de tentar novamente.
