---
name: software-architecture
description: Orienta arquitetura modular, separacao de responsabilidades, modelagem e decisoes tecnicas deste PWA offline-first.
---

# Skill de arquitetura de software

## Quando utilizar

Use ao criar ou revisar estrutura de pastas, limites de modulo, modelos de dados, fluxos de sincronizacao, decisoes de dependencia ou ADRs.

## Principios obrigatorios

- Preferir a arquitetura mais simples que preserve confiabilidade offline e manutencao.
- Separar dominio, persistencia local, integracao remota, interfaces e geracao de documentos.
- Mantener os tres formularios tipados e independentes.
- Regras de negocio nao devem ficar dentro de componentes visuais.
- Excluir logica duplicada entre interface, schemas, persistencia e sincronizacao.
- Registrar decisoes relevantes em ADR curto em `docs/decisions/`.
- Nao apresentar arquitetura futura como funcionalidade ja implementada.

## Padroes recomendados

- App Router do Next.js para rotas e layouts.
- Modulos por funcao: `domain`, `db`, `sync`, `storage`, `pdf`, `forms` e `features`.
- Schemas Zod como fontes de validacao compartilhavel.
- UUID gerado no cliente para entidades e anexos.
- Repositorios ou stores pequenos para acesso a Dexie.
- Servicos puros para calculos, classificacoes e transformacoes.
- Servicos de sincronizacao separados dos componentes React.
- Timestamps persistidos em UTC e apresentados em horario de Brasilia.

## Exemplo de organizacao

```text
src/
  app/
  features/
    anexo-a/
    anexo-b/
    anexo-c/
  domain/
  db/
  sync/
  pdf/
  lib/
```

## Erros comuns a evitar

- Usar um modelo generico `record` para os tres anexos.
- Colocar chamadas Supabase diretamente em componentes.
- Criar abstracoes antes de existirem necessidades concretas.
- Adicionar tabelas ou entidades sem justificativa.
- Usar last-write-wins sem tratar risco de perda de dados de campo.
- Criar um microsservico ou fila externa desnecessaria.

## Checklist de revisao

- Os limites de responsabilidade estao claros?
- A persistencia local funciona sem a interface ou rede?
- Os modelos distinguem Anexo A, B e C?
- O fluxo pode ser retomado apos fechamento da aplicacao?
- Uma nova regra foi documentada uma unica vez?
- A mudanca reduz ou aumenta complexidade no contexto real de 1 a 10 usuarios?
- Ha ADR quando a decisao afeta prazo, dados ou tecnologia?

## Referencias internas

- Termo de Referencia: paginas 32 a 40 para os anexos A, B e C.
- Arquitetura geral: `docs/architecture/overview.md`, quando existir.

