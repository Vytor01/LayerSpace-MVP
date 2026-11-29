--LayerSpace - MVP

Assistente local para organizar projetos de composição 2.5D e registrar propriedades World/Editor dos layers.

--Executar

Requisito: Node.js 26 LTS (recomendado). O projeto usa o módulo `node:sqlite` integrado ao Node.js; não precisa instalar MySQL, SQLite Server, XAMPP ou dependências do npm.

1. Instale o Node.js LTS: https://nodejs.org/pt-br/download.
2. Extraia esta pasta.
3. Abra um terminal dentro da pasta `LayerSpace_MVP`.
4. Execute `npm start`.
5. Acesse http://localhost:3000.
6. Para encerrar, volte ao terminal e pressione `Ctrl + C`.

Não é necessário executar `npm install`: o MVP não possui dependências externas.

--O que está implementado

- Cadastro, listagem, pesquisa, edição de nome/descrição e exclusão de projetos.
- Cadastro, listagem, pesquisa, seleção, renomeação e exclusão de layers.
- Propriedades World: X, Y e Z.
- Propriedades Editor: X, Y e escala.
- Botões Definir World e Definir Editor, que persistem os valores e registram as referências individuais do layer.
- Banco SQLite real, criado automaticamente em `data/layerspace.sqlite`.
- Validação no front-end e no servidor, tratamento de erros e mensagens de retorno.
- Relacionamento projeto → layers, com exclusão em cascata.
- Testes automatizados executados com `npm test`.

--Limites intencionais desta versão

- O recálculo entre World e Editor ainda não foi implementado. Não existe botão Update.
- A câmera aparece como marcador visual fixo. Não tem propriedades X/Y/Z, não pode ser modificada e não é salva no banco.
- A movimentação simulada de câmera por transformação global ainda não foi implementada.
- O aplicativo é local e não possui login ou sincronização na nuvem.

--Banco de dados

O esquema está em `database/schema.sql`. Ao iniciar, o servidor cria automaticamente o arquivo `data/layerspace.sqlite` e garante a existência das tabelas `usuario`, `projeto` e `layer`.

O registro de `usuario` é um perfil local criado automaticamente, sem login. A tabela `camera` foi intencionalmente removida: a câmera não possui estado persistente neste MVP.

--Testes

npm test

Os testes usam um banco SQLite em memória, portanto não alteram os dados do usuário.

--Estrutura

```text
LayerSpace_MVP/
├── database/
│   ├── schema.sql
│   └── consultas_exemplo.sql
├── data/ # O arquivo SQLite é criado aqui ao iniciar
├── docs/
│   ├── DOCUMENTACAO_TECNICA.md
│   ├── MANUAL_DO_USUARIO.md
│   └── RELATORIO_DE_TESTES.md
├── public/
│   ├── app.js
│   ├── index.html
│   └── styles.css
├── src/
│   ├── app.js # API HTTP e arquivos estáticos
│   └── db.js # Conexão e inicialização do SQLite
├── tests/
│   └── api.test.js
├── .gitignore
├── package.json
├── INICIAR_LAYERSPACE.bat
├── README.md
└── server.js
```

--Git e GitHub

O projeto já contém um repositório Git local com quatro commits de montagem. Configure seu nome/e-mail e conecte-o ao repositório remoto seguindo `docs/MANUAL_DO_USUARIO.md`, seção Publicar no GitHub.


