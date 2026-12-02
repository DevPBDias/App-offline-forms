# Modelo de dados

## Persistencia local

O banco Dexie `siga-offline` possui:

- `anexoA`
- `anexoB`
- `anexoC`
- `photographs`
- `syncOperations`

Os registros A, B e C sao entidades independentes. Nesta etapa, `data` permanece estruturado por dominio, mas os campos oficiais nao foram definidos nem validados ainda.

Todos os timestamps sao armazenados em ISO 8601 UTC. Apresentacao em horario local brasileiro sera aplicada nas proximas interfaces.

## Fotos

Cada foto possui UUID proprio, identificador do registro relacionado, Blob, MIME, tamanho, data de captura, coordenadas opcionais e estado de upload.

## Estrutura remota

A migration inicial cria tabelas separadas para os tres anexos, metadados de fotos e operacoes de sincronizacao. Todas as tabelas de dados possuem `owner_id` e RLS.
