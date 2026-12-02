---
name: testing-quality
description: Orienta testes unitarios, integracao, E2E, offline, sincronizacao e PDFs deste projeto.
---

# Skill de testes e qualidade

## Quando utilizar

Use ao criar testes, criterios de aceite, fixtures, cenarios offline, simulacoes de falha ou validacao de documentos.

## Principios obrigatorios

- Testar comportamento, nao detalhes internos triviais.
- Testar offline, retry, fechamento e reabertura.
- Testar falhas parciais de dados e fotos.
- Testar repeticao da sincronizacao sem duplicacao.
- Testar formularios com dados validos, incompletos e invalidos.
- Testar PDFs com texto longo e fotos reais.
- Nao inventar ou declarar sucesso sem execucao verificavel.

## Padroes recomendados

- Vitest para testes unitarios e schemas.
- Testing Library para componentes e formularios.
- Playwright para fluxos browser, mobile e offline.
- Fixtures pequenas baseadas no TDR.
- Testes deterministas de clock e UUID quando necessario.
- Interceptar ou simular a API sem acoplar o teste a rede externa.
- Separar testes do calculo do indice, persistencia, sync e composicao PDF.

## Cenarios essenciais

1. Criar registro online.
2. Criar registro offline.
3. Fechar e reabrir com rede desativada.
4. Tirar ou selecionar fotos offline.
5. Gerar PDF offline.
6. Restaurar rede e sincronizar dados.
7. Falhar uma foto e retomar somente ela.
8. Repetir sync e confirmar ausencia de duplicidade.
9. Interromper sync e reabrir.
10. Validar PDF com fotos e texto longo.

## Erros comuns a evitar

- Testar apenas quando a rede esta ativa.
- Usar mocks que ocultam o armazenamento real.
- Comparar URL temporaria em vez do conteudo persistido.
- Declarar PDF valido sem abrir ou verificar paginas.
- Cobrir constantes triviais e deixar fluxos criticos sem teste.
- Ignorar acentuacao, CPF, unidades e dados geograficos.

## Checklist de revisao

- Os cenarios criticos possuem teste focado?
- O teste falha se dados forem perdidos ou duplicados?
- Falha parcial e retomada foram cobertas?
- Fechar/reabrir foi simulado em IndexedDB real?
- O teste offline nao depende de cache externo?
- O PDF foi validado com um parser ou visualmente?
- O comando executado e o resultado real sao registrados?
