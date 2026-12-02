# Seguranca

## Configuracao

Defina no ambiente:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Nao utilize a chave `service_role` no frontend.

## Supabase

As migrations habilitam RLS nas tabelas de dados e Storage privado. Policies relacionam `owner_id` ou a pasta do bucket ao `auth.uid()`.

## Sessao

A interface distingue carregamento, usuario autenticado e usuario sem sessao. Uma sessao valida recuperada pelo Supabase Auth pode continuar aberta mesmo sem internet. Falha de rede nao derruba nem converte em autenticado inexistente.
