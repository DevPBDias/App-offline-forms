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
- Registros incompletos nao geram PDF. A regra e validada no formulario e novamente no gerador.
- Editar um registro concluido o devolve ao estado de rascunho; e preciso conclui-lo novamente antes de exportar.
- Campos sem valor aparecem como `Não informado`.
- Fotos sao embarcadas diretamente dos Blobs persistidos no IndexedDB, em proporcao original.
- O Anexo B exige pelo menos uma foto ainda ativa no aparelho; uma foto com exclusao enfileirada nao conta.
- Fotos grandes podem ser reduzidas em navegador antes da incorporacao.
- PDFs combinados seguem a ordem Anexo A, Anexo B e Anexo C.
- O Anexo A preserva a ordem e os campos do TDR, usa o estilo preto do Anexo C e pagina automaticamente; as respostas do indice e o croqui sao incorporados ao documento.
- O Anexo C segue a ordem e os campos do modelo oficial, com cabecalhos e valores em preto e hierarquia tipografica consistente com o Anexo B. A quantidade de paginas varia conforme o conteudo; a paginacao automatica evita cortes e sobreposicoes.

A aplicacao nao envia dados para APIs externas durante a composicao.

## Regras de conclusao

As regras foram definidas com base nos modelos das paginas 32–40 do TDR e na confirmacao do responsavel pelo produto:

- **Anexo A:** todos os campos do modelo, CPF valido, os 11 parametros macroscopicos e o croqui. A descricao de outra condicao e a de outros usos so sao exigidas quando essas opcoes forem selecionadas. O texto “CPF incluido” e tratado como instrucao do TDR, nao como um segundo campo; dados antigos podem ser migrados do campo legado ao salvar.
- **Anexo B:** data, identificacao da nascente, localizacao, descricao, proposicao de acoes e ao menos uma fotografia persistida.
- **Anexo C:** data, nome e CPF valido do produtor, municipio e nome da propriedade. Os demais campos, inclusive listas repetiveis, sao opcionais; CPF do proprietario, quando informado, deve ser valido.

No Anexo A, a soma 21 permanece sem classe porque o TDR define a Classe E como “abaixo de 21”. A tela e o PDF sinalizam que essa pontuacao nao tem classificacao oficial; o sistema nao a converte para outra classe.

## Inspecao visual automatizada

O teste `src/test/pdf-visual.test.ts` gera arquivos representativos em `.test-results/pdf/`, extrai suas paginas com PDF.js e cria PNGs para conferencia. Ele cobre os tres anexos, cinco fotos no Anexo B e o documento combinado.

Execute:

```bash
npm run test:pdf:visual
```
