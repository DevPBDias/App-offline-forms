# Geracao de PDFs

## Estado implementado

A geracao de PDFs ocorre no navegador com `pdf-lib`. Os dados sao recuperados das tabelas Dexie ja existentes e as fotos do Anexo B sao recuperadas pelo `photographRepository`.

## Modulos

- `src/features/pdf/layout.ts`: pagina A4, margens, cabecalho, secoes, tabelas, imagens e rodape.
- `src/features/pdf/anexo-a.ts`: documento do Anexo A.
- `src/features/pdf/anexo-b.ts`: documento do Anexo B e incorporacao das fotos locais.
- `src/features/pdf/anexo-c.ts`: documento do Anexo C.
- `src/features/pdf/service.ts`: geracao individual, documento combinado, nome de arquivo, download e compartilhamento.

## Comportamento

- Registros concluidos geram documentos finais.
- Registros incompletos geram documentos identificados como RASCUNHO e indicam pendencias conhecidas.
- Campos sem valor aparecem como `Nao informado`.
- Fotos sao embarcadas diretamente dos Blobs persistidos no IndexedDB, em proporcao original.
- Fotos grandes podem ser reduzidas em navegador antes da incorporacao.
- PDFs combinados seguem a ordem Anexo A, Anexo B e Anexo C.

A aplicacao nao envia dados para APIs externas durante a composicao.

## Inspecao visual automatizada

O teste `src/test/pdf-visual.test.ts` gera arquivos representativos em `.test-results/pdf/`, extrai suas paginas com PDF.js e cria PNGs para conferencia. Ele cobre os tres anexos, cinco fotos no Anexo B e o documento combinado.

Execute:

```bash
npm run test:pdf:visual
```
