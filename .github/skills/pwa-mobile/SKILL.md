---
name: pwa-mobile
description: Orienta PWA, service worker, cache, instalacao, camera, GPS e uso confiavel em celulares.
---

# Skill PWA e mobile

## Quando utilizar

Use ao configurar manifest, service worker, cache, instalacao, responsividade, camera, geolocalizacao ou experiencia mobile.

## Principios obrigatorios

- Operacoes essenciais devem continuar apos o primeiro carregamento sem rede.
- Caches nunca podem ser a unica copia de dados ou fotos.
- Captura de camera e upload devem produzir blobs persistentes no IndexedDB.
- GPS deve ser opcional e tratar permissao negada sem perder o registro.
- Sincronizacao em segundo plano no iOS nao pode ser considerada garantida.
- Interface prioriza celular, areas de toque, teclado e leitura ao ar livre.

## Padroes recomendados

- Manifest com nome, iniciais, cores e icones adequados.
- Service worker para app shell, assets estaveis e fallback controlado.
- Cache Network-First ou Stale-While-Revalidate somente em recursos apropriados.
- Nunca cachear dados privados atraves de cache geral sem criterio.
- Captura pela camera e selecao da galeria como opcoes separadas.
- Preview persistente apos selecao.
- Permitir remover e substituir foto sem perder as demais.
- Reexecutar sincronizacao ao retornar da cena de segundo plano.

## Erros comuns a evitar

- Tratar cache do service worker como banco de dados.
- Fazer install no iOS prometer sincronizacao em segundo plano garantida.
- Bloquear o salvamento quando GPS ou camera estiver indisponivel.
- Converter a foto em URL temporaria e perder referencia apos reabertura.
- Usar rotulos ou botoes pequenos em formularios de campo.
- Fazer fetch do app shell sem estrategia de falha.

## Checklist de revisao

- A aplicacao abre offline apos o primeiro acesso?
- Dados e fotos permanecem depois de fechar e abrir?
- Camera abre em HTTPS ou contexto seguro adequado?
- Permissao GPS negada nao impede salvar?
- Instalacao esta configurada no Android e considerada no iOS?
- Layout foi testado em telas pequenas e orientacao vertical?
- O status de sincronizacao informa um retorno manual ou automatico?

