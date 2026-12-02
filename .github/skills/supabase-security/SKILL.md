---
name: supabase-security
description: Orienta modelagem Supabase, PostgreSQL, autenticacao, RLS e Storage com privacidade dos dados ambientais.
---

# Skill Supabase e seguranca

## Quando utilizar

Use ao definir tabelas, migrations, usuarios, Auth, policies RLS, Storage, contratos RPC ou integracao remota.

## Principios obrigatorios

- Supabase sera backend secundario e confirmacao remota, nao fonte operacional offline.
- UUID gerado no cliente deve ser aceito pelo banco.
- RLS deve ser habilitado em todas as tabelas de dados de usuario.
- Storage deve ter policy alinhada ao proprietario ou equipe autorizada.
- Nao expor secrets ou service role keys no cliente.
- Nao usar dados pessoais em logs, erros ou analytics sem necessidade.
- Falha de Auth deve impedir criacao ou sincronizacao remota.

## Padroes recomendados

- Tabelas tipadas no PostgreSQL correspondentes aos dominios.
- Relacionar fotos a UUID da entidade e manter metadados no banco.
- Buckets privados por padrao.
- Idempotencia por chave unica e UUID de registro.
- Transacoes ou RPC quando varias confirmacoes precisarem ser atomicas.
- Policies baseadas em usuario autenticado e papeis confirmados.
- Migracoes versionadas e reversao documentada.

## Erros comuns a evitar

- Publicar bucket ou tabela sem RLS.
- Usar service role no bundle web.
- Confiar apenas em IDs enviados pelo cliente sem policy.
- Mesclar os tres anexos em uma tabela JSON sem tipagem.
- Apagar a fonte remota ou local sem confirmar dependencias.
- Logar CPF, telefone ou payload completo.

## Checklist de revisao

- RLS esta habilitado e testado como usuario nao autorizado?
- Tabelas e policies usam o UUID correto?
- Storage impede leitura e escrita indevidas?
- Operacao repetida nao duplica registro?
- Variaveis sensiveis ficaram fora do cliente?
- Dados pessoais sao necessarios e protegidos?
- Migracoes possuem testes ou verificacao de schema?

