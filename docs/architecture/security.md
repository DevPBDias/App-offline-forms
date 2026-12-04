# Seguranca

## Configuracao

Defina no ambiente:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (somente servidor, necessário para gestão administrativa)

Nao utilize a chave `service_role` no frontend nem em logs. A chave privada e lida apenas pelos Route Handlers server-side; o browser nunca recebe esse valor.

## Supabase

As migrations habilitam RLS nas tabelas de dados e Storage privado. Policies relacionam `owner_id` ou a pasta do bucket ao `auth.uid()`.

A migration `202612040001_trusted_user_profiles.sql` cria `public.user_profiles` como fonte de papel e estado da conta. Os papeis possiveis sao `admin` e `member`; os estados sao `invited`, `active` e `disabled`. Contas existentes sao inicializadas como membro, exceto os dois administradores preexistentes (`ricdias1969@gmail.com` e `devpbdias@gmail.com`), que sao preservados. Novos usuarios recebem papel `member`; metadados enviados pelo usuario nao podem promover a conta. Confirmar o e-mail ativa contas em estado `invited`.

As funcoes `is_siga_admin()` e `is_siga_active_user()` consultam essa tabela e sao usadas pelas policies das tabelas e do bucket de fotos. Contas desativadas deixam de acessar dados remotos. Administradores ativos podem consultar e editar registros de todos os membros; membros ativos permanecem limitados aos proprios registros. A aplicacao usa `app_metadata.siga_role` para apresentar a interface administrativa. O fallback por e-mail mantem menus de sessoes antigas visiveis ate a renovacao do token, mas nao concede acesso: RLS e RPCs no banco sao a autoridade.

A migration esta versionada e o usuario confirmou que `202612040001_trusted_user_profiles.sql` foi aplicada no Supabase do projeto. A aplicacao remota das policies nao foi testada de forma integrada nesta sessao. A desativacao remota tambem nao apaga dados que ja estejam no dispositivo.

## Gestao de contas

Convites e mudancas de estado passam por `src/app/api/admin/users/route.ts`. Cada requisicao valida a sessao com `auth.getUser()` e exige que a funcao `is_siga_admin()` confirme papel e estado ativos no banco antes de criar o cliente `service_role`. O payload de convite aceita apenas e-mail e nome; a trigger da migration cria o novo perfil como `member`, e somente a confirmacao do e-mail ativa uma conta `invited`. A interface nao pode promover papeis. Administradores podem desativar ou reativar apenas membros confirmados; o endpoint rejeita alteracao da propria conta, ativacao manual de convite e origem cross-site.

O cliente administrativo retorna somente campos permitidos para a lista e as respostas usam `Cache-Control: no-store`. A chave `SUPABASE_SERVICE_ROLE_KEY` deve ser configurada como segredo de servidor no ambiente de deploy. Os URLs de `/perfil/redefinicao` precisam estar na lista de redirecionamentos permitidos do Supabase Auth; mantenha `/update-password` durante a validade de convites antigos. Convite e recuperacao por e-mail ainda precisam ser exercitados com o provedor e os templates reais do projeto antes do aceite.

## Sessao

A interface distingue carregamento, usuario autenticado e usuario sem sessao. Uma sessao valida recuperada pelo Supabase Auth pode continuar aberta mesmo sem internet. Falha de rede nao derruba nem converte em autenticado inexistente.

## Cofre local offline

No primeiro acesso com Supabase, o usuario configura um PIN numerico de seis digitos. A senha do Supabase nunca e persistida. A chave AES-GCM de 256 bits e derivada do PIN com PBKDF2-SHA-256 (600.000 iteracoes) e salt aleatorio. Para manter o acesso entre reloads e reaberturas, a chave nao extraivel tambem fica no IndexedDB ate o logout explicito; o logout remove essa chave local.

Os campos dos Anexos A/B/C, os bytes e metadados sensiveis das fotografias e o payload das operacoes da outbox sao criptografados no IndexedDB. IDs, vinculos necessarios a consultas, status, timestamps operacionais e alguns metadados permanecem em claro. Como a chave de sessao e persistida para restaurar o acesso, ela nao protege contra alguem que ja tenha acesso ao perfil do navegador ou consiga executar codigo na origem. PIN de seis digitos oferece resistencia limitada a ataque offline quando a chave de sessao foi removida; isso nao equivale a protecao de hardware nem a autenticacao Supabase.

O acesso offline por e-mail + PIN libera apenas dados locais do cofre correspondente. Nao habilita sincronizacao nem privilegios administrativos. Esquecer o PIN nao permite recuperar conteudo local nao sincronizado. Com uma sessao Supabase, o usuario pode solicitar redefinicao e apagar explicitamente o cache local da conta; dados sincronizados podem ser baixados novamente.
