# SIGA — Formulários Ambientais

Aplicação web instalável (PWA) para preencher e acompanhar os formulários ambientais dos Anexos A, B e C. O SIGA foi projetado para permitir trabalho de campo com conectividade instável: formulários e fotografias são gravados no aparelho e sincronizados com o Supabase quando a aplicação consegue se conectar.

> **Importante:** este README descreve o comportamento encontrado no código atual. Ele não certifica que todos os campos, critérios ou documentos estejam em conformidade integral com o Termo de Referência. Para uso oficial, valide os formulários e PDFs com o documento de referência do projeto.

## Funcionalidades

### Acesso e perfil

- Autenticação por e-mail e senha usando o Supabase Auth.
- No primeiro acesso online, o usuário configura um PIN local de seis dígitos. Depois, pode abrir os dados locais com e-mail + PIN mesmo sem uma sessão Supabase ativa.
- O desbloqueio local permanece após reload e reabertura do aplicativo até o usuário sair explicitamente da sessão.
- As rotas internas exigem uma sessão Supabase e o desbloqueio do cofre local, ou uma sessão local offline aberta pelo PIN.
- A tela Perfil exibe informações da conta, versão do aplicativo e um indicador de conexão.
- Administradores ativos cadastram membros na tela `/perfil/cadastro`, consultam o estado das contas e desativam/reativam membros. A ativação inicial depende da confirmação do e-mail.
- A tela `/perfil/redefinicao` permite atualizar a senha com sessão Supabase online; a recuperação por e-mail também abre essa tela. A senha nunca é salva no IndexedDB.
- Usuários com perfil administrativo autorizado podem consultar registros remotos de diferentes proprietários e abrir formulários para visualização ou edição. O acesso é limitado também pelas policies do banco.

### Formulários

Cada anexo tem rota, formulário, validação e armazenamento local próprios:

| Anexo | Finalidade apresentada no aplicativo | Recursos atuais |
| --- | --- | --- |
| A | Diagnóstico da nascente | Formulário dividido em etapas, validação, classificação do impacto quando os parâmetros necessários foram preenchidos e croqui. |
| B | Ficha individual da nascente | Formulário em etapas, registro de fotografias pela câmera ou galeria e captura opcional de coordenadas quando o dispositivo disponibiliza localização. |
| C | Avaliação da propriedade rural | Formulário em etapas, listas repetíveis opcionais e validação do CPF do produtor para concluir. |

Os campos são salvos automaticamente enquanto o usuário preenche. As regras de conclusão seguem os critérios descritos em [Geração de PDFs](docs/architecture/pdf-generation.md) e gravam o estado de conclusão **no aparelho**; isso, por si só, não significa que o Supabase já confirmou a sincronização. Editar um registro concluído o devolve a rascunho.

### Registros e documentos

- A tela Registros apresenta os formulários disponíveis no aparelho; para administradores, também consulta registros remotos autorizados.
- É possível pesquisar, filtrar rascunhos/concluídos, ordenar por data e abrir um formulário. O PDF só é habilitado para registros concluídos e o gerador também recusa dados incompletos.
- A geração do PDF é feita localmente com `pdf-lib`. O PDF do Anexo B pode incluir as fotografias locais; o croqui salvo no Anexo A também é incorporado ao documento.
- Em dispositivos compatíveis, o arquivo gerado pode ser compartilhado; caso contrário, o navegador oferece o download.

## O que pode ser feito offline

O acesso offline depende de condições prévias:

1. Abra o aplicativo com conexão, autentique-se no Supabase e configure o PIN local.
2. O aplicativo precisa ter sido aberto antes no aparelho para o service worker guardar o app shell. Se a sessão local ainda não foi encerrada, o acesso desbloqueado é restaurado ao reabrir; após sair explicitamente, será necessário entrar com e-mail e PIN offline.
3. O registro que será reaberto precisa estar salvo localmente. Um formulário que existe apenas na nuvem, ou fotografias remotas ainda não baixadas, não ficam disponíveis sem rede.

Com o cofre local desbloqueado e os dados necessários no aparelho, é possível:

- preencher e editar formulários disponíveis no IndexedDB;
- continuar rascunhos locais;
- concluir um formulário e mantê-lo salvo localmente;
- adicionar fotografias no Anexo B: os arquivos são persistidos como `Blob` no IndexedDB antes do envio;
- gerar PDFs de formulários concluídos usando os dados e as fotografias que já estão disponíveis localmente.
- sair da sessão Supabase e voltar a abrir os dados locais com o e-mail e o PIN configurado neste aparelho.

O acesso offline por PIN é local: não autentica no Supabase, não habilita ações administrativas e não sincroniza. Ao voltar a entrar online, as operações pendentes podem ser enviadas. O salvamento local não depende de uma resposta do Supabase.

### O que depende de conexão ou de dados previamente baixados

- Fazer login online com senha do Supabase, configurar o PIN pela primeira vez ou recuperar o PIN esquecido.
- Convidar membros, alterar estado de uma conta, alterar senha ou solicitar recuperação por e-mail.
- Buscar pela primeira vez um formulário existente apenas no Supabase.
- Consultar a lista remota de registros administrativos.
- Baixar fotografias remotas que ainda não estejam no aparelho.
- Enviar formulários, metadados e fotografias ao Supabase.
- Confirmar no servidor que uma alteração ou exclusão foi sincronizada.

O indicador “Online/Offline” utiliza o estado de rede informado pelo navegador; “Online” não garante que o Supabase esteja acessível ou que a sincronização tenha sido concluída.

## Como a sincronização funciona

### 1. Gravação local e outbox

O banco operacional do navegador é o IndexedDB, acessado com Dexie. Ele tem tabelas locais separadas para Anexos A, B e C, além de fotografias e operações de sincronização.

Ao salvar uma alteração, o registro e a operação correspondente são gravados em uma transação local. Para fotografias, o `Blob` e a operação de upload também são persistidos localmente. A outbox contém, entre outros dados, o identificador da operação, o registro relacionado, o tipo de operação, tentativas, estado e próxima tentativa.

### 2. Quando a aplicação tenta sincronizar

Com uma sessão Supabase autenticada e o cofre desbloqueado, o SyncManager inicia a sincronização:

- ao iniciar a aplicação;
- ao voltar para primeiro plano;
- ao receber o evento de rede `online`;
- periodicamente, a cada 30 segundos, enquanto a aplicação está aberta.

O evento `online` é apenas um gatilho para tentar novamente; a confirmação depende das respostas do Supabase. **Não há garantia de sincronização em segundo plano depois que o navegador ou o aplicativo é fechado.**

### 3. Envio de formulários e fotografias

- Cada anexo é enviado à sua tabela remota correspondente, com UUID do cliente e `upsert` por identificador.
- Operações de formulário são priorizadas; um upload de fotografia aguarda a confirmação do formulário pai e não é iniciado se ele estiver excluído.
- Fotografias são enviadas ao bucket privado do Supabase Storage; os metadados são gravados na tabela `photographs`.
- A fotografia local só passa ao estado de upload concluído após o envio do arquivo e a confirmação dos metadados.
- A exclusão de uma fotografia, inclusive ao excluir um registro local, entra na outbox com chave idempotente. O Blob local é preservado e ocultado da tela até o Supabase confirmar a exclusão; falhas podem ser retomadas sem perder o arquivo.
- Falhas são registradas na outbox. O serviço tenta novamente com espera exponencial limitada a 60 segundos; após oito tentativas, a operação fica disponível para retomada manual na tela Registros.
- Operações deixadas em estado `syncing` por mais de cinco minutos podem ser recuperadas na próxima execução do serviço.
- Se a sessão mudar durante a execução, o transporte interrompe o envio sem consumir uma tentativa e exige a conta que iniciou aquela sincronização.

### 4. Recebimento e conflitos

O transporte também consulta as tabelas remotas dos três anexos, em páginas de até 500 registros. O merge não substitui registros locais ainda pendentes ou em erro, nem registros locais considerados mais recentes.

Se a verificação de atualização detectar um conflito, a operação não é reenviada automaticamente. O registro local é preservado para conferência; o fluxo atual pede que o usuário abra o formulário, revise os dados e salve uma nova versão.

> **Limite atual:** o pull é uma leitura paginada da coleção, não uma replicação incremental por checkpoint. Conflitos usam comparação de `updated_at`; isso não equivale a uma resolução transacional ou a uma mesclagem automática entre dispositivos.

## Fotografias e localização

- No Anexo B, o usuário pode escolher a câmera ou a galeria, conforme o suporte do dispositivo e do navegador.
- A foto selecionada é salva localmente antes do upload. A prévia usa uma URL temporária criada a partir do `Blob` armazenado.
- A localização é opcional. Se o navegador não oferecer geolocalização, a permissão for negada ou a captura falhar, a foto ainda pode ser salva sem coordenadas.
- Fotografias remotas são baixadas quando o Anexo B é carregado e há conectividade; uma falha de download permite continuar usando as fotos já armazenadas localmente.

## Limitações e cuidados conhecidos

- **Primeiro acesso offline não é garantido.** O service worker, registrado em produção, mantém um cache limitado do app shell e de assets estáticos; ele não cacheia formulários ou outros dados privados. Nem todas as rotas e recursos estarão necessariamente disponíveis se nunca tiverem sido carregados.
- A sessão Supabase pode expirar ou deixar de ser restaurável; será necessário conectar-se para autenticar e sincronizar novamente. O PIN continua limitado ao acesso local e não restaura a sessão Supabase.
- O PIN de seis dígitos abre somente o cofre local e não substitui a senha do Supabase. A senha Supabase não é armazenada no aparelho.
- Para restaurar o acesso sem PIN após reload, a chave criptográfica não extraível é mantida no IndexedDB até o logout explícito. Quem já tem acesso ao perfil do navegador ou executa código na origem pode usar essa chave; o PIN não protege os dados contra esse cenário.
- Os conteúdos dos Anexos A/B/C, os bytes e metadados sensíveis das fotografias e os payloads da outbox são criptografados com AES-GCM. O PIN deriva uma chave usando PBKDF2; identificadores, estados de sincronização e alguns metadados operacionais permanecem visíveis no IndexedDB.
- Se o PIN for esquecido, a redefinição exige uma sessão Supabase e confirmação para apagar o cache local daquela conta. Dados ainda não sincronizados serão perdidos; dados remotos sincronizados podem ser baixados novamente. PIN curto não protege contra tentativas offline sofisticadas se alguém copiar o banco.
- O IndexedDB pertence ao perfil do navegador/dispositivo. Limpar os dados do site, trocar de navegador ou perder o aparelho pode remover dados ainda não sincronizados. Não limpe os dados do site enquanto houver operações pendentes.
- Fechar o aplicativo não aciona um mecanismo de sincronização em segundo plano garantido, especialmente em dispositivos móveis.
- A exclusão do registro e a exclusão de cada fotografia são operações remotas distintas, não uma única transação. Em falha parcial, o registro e algumas fotos podem já estar excluídos enquanto as demais operações aguardam retry; os Blobs ainda pendentes permanecem no aparelho.
- A inspeção visual mais recente dos PDFs encontrou o título do Anexo A cortado e texto sobreposto em tabelas dos Anexos A e C. Corrigir e revisar o layout antes de considerar os documentos prontos para uso oficial.

## Arquitetura e segurança

```text
Interface Next.js
       |
       +-- Dexie / IndexedDB
       |     +-- Cofre local AES-GCM (PIN)
       |     +-- Anexos A, B e C criptografados
       |     +-- Fotografias e outbox criptografadas
       |
       +-- SyncService / transporte Supabase
             +-- Supabase Auth
             +-- PostgreSQL (Anexos A, B e C; metadados)
             +-- Supabase Storage (fotografias)
```

- O IndexedDB é a fonte operacional imediata para edição offline.
- Supabase é o backend remoto para autenticação, confirmação e acesso compartilhado.
- As migrations criam tabelas distintas para os anexos, habilitam RLS e configuram o bucket de fotografias como privado.
- A autorização remota é aplicada pelas policies do Supabase. A chave `service_role` não deve ser usada no navegador.
- As migrations administrativas são necessárias para as operações administrativas previstas no aplicativo.

## Tecnologias

- Next.js com App Router e React
- TypeScript
- Supabase Auth, PostgreSQL, RLS e Storage
- Dexie sobre IndexedDB
- React Hook Form e Zod
- `pdf-lib` para geração local dos PDFs
- Service worker e Web App Manifest para recursos PWA
- Vitest, Testing Library e `fake-indexeddb` nos testes

## Executar localmente

### Requisitos

- Node.js e npm compatíveis com o projeto
- Projeto Supabase configurado
- Variáveis de ambiente locais:

```text
NEXT_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=SUA_CHAVE_PUBLICA_ANON
SUPABASE_SERVICE_ROLE_KEY=CHAVE_PRIVADA_APENAS_NO_SERVIDOR
```

Crie um arquivo `.env.local` na raiz com os valores do seu projeto. Esse arquivo é ignorado pelo Git. `SUPABASE_SERVICE_ROLE_KEY` é usada somente pelos Route Handlers do servidor para gestão administrativa; nunca a exponha no navegador ou em logs.

No Supabase, configure os URLs de redirecionamento de Auth para incluir `http://localhost:3000/perfil/redefinicao` e o endereço de produção correspondente. Mantenha também `/update-password` na allowlist enquanto houver convites antigos enviados com essa URL. O envio real de convites e recuperação depende do provedor de e-mail e dos templates configurados no projeto.

### Instalação e execução

```bash
npm install
npm run dev
```

Abra `http://localhost:3000`. As migrations de `supabase/migrations/` devem ser aplicadas ao projeto Supabase na ordem dos nomes antes de validar autenticação, sincronização ou recursos administrativos.

## Comandos úteis

```bash
npm run dev              # ambiente de desenvolvimento
npm run build            # build de produção
npm run start            # servidor de produção local
npm run lint             # ESLint
npm run typecheck        # verificação TypeScript
npm test                 # testes automatizados
npm run test:pdf:visual  # teste visual dos PDFs
```

O service worker é registrado somente em produção; portanto, testar o comportamento PWA exige uma build/servidor de produção em contexto seguro, ou `localhost`.

## Estrutura do projeto

```text
src/
  app/                 Rotas: início, login, perfil, cadastro, redefinição, registros e formulários
  components/          Componentes compartilhados e registro do service worker
  db/                  Schema Dexie e repositórios locais
  domain/              Tipos dos registros, fotos e operações
  features/
    auth/              Sessão, proteção de rotas e perfil administrativo
    forms/             Formulários A, B e C, validação e autosave
    home/              Início e rascunhos recentes
    pdf/               Composição e exportação dos PDFs
    photographs/       Persistência local e recuperação de fotos
    records/           Componentes da tela Registros
    sync/              Inicialização da sincronização
  lib/supabase/        Clientes Supabase de navegador e servidor
  sync/                Serviço da outbox e transporte Supabase
supabase/migrations/   Schema, RLS e operações administrativas
docs/architecture/     Documentação de arquitetura e operação
```

## Documentação relacionada

- [Sincronização offline](docs/architecture/offline-sync.md)
- [Visão geral da arquitetura](docs/architecture/overview.md)
- [Modelo de dados](docs/architecture/data-model.md)
- [Segurança](docs/architecture/security.md)
- [Geração de PDFs](docs/architecture/pdf-generation.md)
- [Termo de Referência](TDR_SDP_SMC_02_2026.pdf)
