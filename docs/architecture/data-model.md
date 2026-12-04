# Modelo de dados

## Persistencia local

O banco Dexie `siga-offline` possui:

- `anexoA`
- `anexoB`
- `anexoC`
- `photographs`
- `syncOperations`
- `offlineVaults`

Os registros A, B e C sao entidades independentes. `data` continua estruturado por dominio e e armazenado criptografado quando o cofre local esta ativo.

O cofre local registra o UUID do usuario, hash do e-mail, salt e prova criptografada; nao guarda PIN nem senha Supabase. Conteudos de formularios, payloads da outbox e bytes/metadados sensiveis das fotografias usam AES-GCM. IDs, owner IDs, estados e timestamps operacionais continuam disponiveis para indexacao e diagnostico.

Timestamps sao armazenados em ISO 8601 UTC e apresentados no horario local brasileiro.

## Fotos

Cada foto possui UUID proprio, identificador do registro relacionado, Blob, MIME, tamanho, data de captura, coordenadas opcionais e estado de upload. O Blob e os metadados da foto sao criptografados no IndexedDB e descriptografados apenas ao usar a foto.

## Estrutura remota

A migration inicial cria tabelas separadas para os tres anexos, metadados de fotos e operacoes de sincronizacao. Todas as tabelas de dados possuem `owner_id` e RLS.
