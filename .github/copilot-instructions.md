# Instrucoes gerais do projeto

Este repositorio desenvolve um PWA offline-first para cadastro de nascentes e propriedades rurais, a partir dos formularios A, B e C do Termo de Referencia oficial.

## Regras obrigatorias

- Consulte a fonte oficial antes de definir campo, opcao, rotulo, criterio ou calculo. O PDF de referencia fica em `TDR_SDP_SMC_02_2026.pdf` na raiz.
- Implemente os Anexos A, B e C separadamente, sem criar uma estrutura generica que misture seus dados.
- SIRGAS 2000, datas UTC no armazenamento e exibicao no horario local brasileiro devem ser tratados com cuidado explicito.
- Local IndexedDB/Dexie e a fila de sincronizacao sao fontes operacionais offline. Nao use apenas `navigator.onLine` para decidir que existe conectividade.
- Dados estruturados e fotos devem ser persistidos antes de considerar uma operacao concluida.
- PDF offline deve ser produzido com `pdf-lib` ou alternativa comprovadamente local, preservando textos longos, fotos e croquis.
- RLS, autenticacao e armazenamento do Supabase devem seguir privacidade e acesso pelo usuario autenticado.
- Evite microsservicos, dependencias desnecessarias, componentes gigantes e logica de sincronizacao dentro de componentes visuais.
- Nao documente uma funcionalidade como existente antes de ela ser implementada e testada.
- Interrompa uma implementacao quando houver conflito com fidelidade ao Termo de Referencia ou integridade dos dados e registre o ponto para validacao humana.

## Skills especializadas

Use a skill correspondente ao trabalho:

- `.github/skills/software-architecture/SKILL.md`: estrutura, modulos, limites e ADRs.
- `.github/skills/offline-first/SKILL.md`: IndexedDB, outbox, sync, retry e conflitos.
- `.github/skills/pdf-generation/SKILL.md`: composicao local de PDFs, fotos e croquis.
- `.github/skills/form-engineering/SKILL.md`: React Hook Form, Zod, autosave e formularios longos.
- `.github/skills/supabase-security/SKILL.md`: banco, RLS, Auth e Storage.
- `.github/skills/pwa-mobile/SKILL.md`: PWA, camera, GPS e compatibilidade mobile.
- `.github/skills/testing-quality/SKILL.md`: testes unitarios, integracao, E2E e offline.

## Fluxo de trabalho

1. Examine o estado real do repositorio e os requisitos relacionados.
2. Localize a evidencia no PDF ou no modelo de dados antes de alterar codigo.
3. Faca mudancas pequenas e verificaveis.
4. Use tipos TypeScript strict e schemas Zod correspondentes.
5. Execute o menor conjunto de testes que cobre a mudanca.
6. Informe arquivos alterados, decisoes, verificacoes, pendencias e limites conhecidos.

