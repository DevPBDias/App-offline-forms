---
name: pdf-generation
description: Orienta geracao offline fiel dos PDFs dos Anexos A, B e C, incluindo fotos e croquis.
---

# Skill de geracao de PDFs

## Quando utilizar

Use ao modelar layouts PDF, preencher campos, inserir imagens, exportar croquis ou testar quebra de pagina e documentos longos.

## Principios obrigatorios

- A fonte visual e os campos devem seguir os Anexos A, B e C do TDR.
- A geracao deve funcionar localmente, sem API externa.
- Textos longos nao podem sobrepor blocos seguintes.
- Fotos devem usar blobs persistentes e preservar a ordem definida no cadastro.
- Croquis devem ser exportados como imagem e associados ao registro correto.
- Nao reproduzir campos ou opcoes nao presentes na fonte oficial sem sinalizacao explicita.

## Padroes recomendados

- Primeira opcao: `pdf-lib`.
- Gerar a partir do modelo original quando houver template ou PDF nao protegido; caso contrario, reproduzir fielmente o layout de referencia.
- Separar coleta de dados, composicao PDF e exportacao.
- Usar coordenadas e tamanhos em pontos PDF.
- Definir limites claros para textos, fotos, tabelas e cabecalho.
- Preservar metadados essenciais do registro no PDF.
- Validar o documento em tamanhos de pagina A4 e em visualizacao mobile.

## Exemplo de fluxo

```text
Carregar dados locais
Validar dados exigidos
Converter fotos locais para bytes
Inserir croqui como PNG
Renderizar as paginas
Persistir o PDF gerado localmente
Exportar ou compartilhar
```

## Erros comuns a evitar

- Usar URL temporaria de objeto ou preview para compor o PDF.
- Usar texto gerado fora do TDR.
- Inserir foto errada por usar apenas indice de array mutavel.
- Deixar campos ou fotos cortados em texto longo.
- Depender de API externa para renderizacao offline.
- Assumir que o PDF foi gravado sem verificar o arquivo.

## Checklist de revisao

- Todos os campos obrigatorios do modelo correspondente aparecem?
- As opcoes correspondem exatamente ao formulario oficial?
- O valor de cada foto corresponde ao registro e a ordem?
- O croqui esta legivel e inserido no local adequado?
- A quebra de pagina foi testada?
- Textos longos, acentuacao e CPF sao preservados?
- O documento pode ser gerado com a rede desativada?

