---
name: form-engineering
description: Orienta React Hook Form, Zod, formularios longos, autosave, validacoes e acessibilidade dos Anexos A, B e C.
---

# Skill de engenharia de formularios

## Quando utilizar

Use ao criar ou alterar formularios, schemas Zod, validacoes, campos repetiveis, autosave, erros ou acessibilidade.

## Principios obrigatorios

- Modelos diferentes para os Anexos A, B e C.
- Schema Zod deve representar opcoes oficiais e validar tipos.
- React Hook Form deve compartilhar o mesmo contrato que o schema.
- Campos dependentes devem ser derivados de dados tipados, nao de texto solto.
- Campos incompletos devem distinguir valor ausente de resposta invalida.
- Autosave nao pode apagar ou sobrescrever dados em estado de sincronizacao.
- Formularios longos devem preservar progresso apos fechar o app.
- A interface deve funcionar bem em celulares com alvo de toque e teclado adequado.

## Padroes recomendados

- `useForm` com `zodResolver` e default values completos.
- Componentes pequenos por secao do formulario.
- Campos repetiveis para culturas, animais e outras atividades.
- Separar validacao de formato, obrigatoriedade e classificacao.
- Usar debounce curto para autosave e indicar status visual.
- Recuperar rascunho local sem ocultar o registro salvo.
- Mostrar erro junto ao campo e em resumo somente quando necessario.
- Sempre informar unidade, formato e exemplo nos campos numericos.

## Validacoes especificas

No Anexo A:

- Os 11 parametros macroscopicos produzem pontuacao de 1 a 3 pontos.
- Somatorio deve ser calculado somente com todos os parametros obrigatorios.
- Classe so pode aparecer apos os 11 parametros estarem preenchidos.
- Classes oficiais: A = 31-33, B = 28-30, C = 25-27, D = 22-24 e E = abaixo de 21.
- Confirmar com responsavel humano a faixa nao coberta por 21 na tabela oficial antes de codificar uma regra para esse numero.

## Erros comuns a evitar

- Criar opcoes que nao existem no TDR.
- Somar parametros vazios como zero sem informar incompletude.
- Calcular classificacao com um valor parcial.
- Usar um unico schema para os tres anexos.
- Autosave em todo caractere com reescrita do registro sincronizado.
- Campos repetiveis sem idestavel para preservar a ordem.

## Checklist de revisao

- A fonte oficial confirma cada rotulo e opcao?
- Zod e React Hook Form usam os mesmos tipos?
- Campos numericos rejeitam valores impossiveis?
- Autosave recupera dados apos reabertura?
- Campos dependentes nao apagam dados silenciosamente?
- Erros sao claros em celular?
- Formularios podem ser navegados por teclado e leitor de tela?

