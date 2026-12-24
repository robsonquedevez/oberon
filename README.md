# Oberon App

## 🌎 Sistema de Monitoramento de Ronda por Geolocalização

**Oberon** tem como objetivo coletar e analisar dados de geolocalização de atividades de ronda. Através de um aplicativo _mobile_, os dados coletados de geolocalização serão enviado para API e armazenados em uma base dados que disponibiliza para o acesso em um sistema _web_ para gestão e análise desses dados.

O sistema web também é responsável pelaa gestão dos dados a indicação de rotas obrigatórias, permitindo a inserção de trajetórias completas no mapa para orientar as equipes que executam as atividades.

A automação dessa atividade pode facilitar o acesso às informações de segurança e a mitigação de falhas humanas.

## 🔨 Reconstrução em andamento

O Oberon está sendo reescrito. O código novo fica em `apps/` e `packages/`. As pastas `server/`, `app/` e `mobile_app/` são a versão antiga e serão removidas no final: **não publique o `server/`**, porque ele tem falhas graves de controle de acesso.

| Pasta                | Conteúdo                                                        |
| -------------------- | --------------------------------------------------------------- |
| `apps/api`           | API em NestJS e PostgreSQL. Pronto: empresas, login, usuários, rondas, trajetos e relatórios  |
| `apps/web`           | App web em React e Vite. Pronto: entrada, agenda do dia, usuários, rondas no mapa e relatórios |
| `packages/contracts` | Formatos de entrada e saída, para API, web e mobile             |

Em cada módulo da API, `domain` tem as regras, `application` tem os casos de uso e `infrastructure` tem banco, HTTP e e-mail. As dependências apontam sempre para `domain`, e o lint verifica isso.

### Rodar a API e o web

Requer Node 22.12 ou mais novo, pnpm e Docker.

```sh
pnpm install
docker compose up -d --wait
cp apps/api/.env.example apps/api/.env
pnpm build
pnpm --filter @oberon/api db:migrate
pnpm --filter @oberon/api dev
pnpm --filter @oberon/web dev           # em outro terminal
```

Abra `http://localhost:5173` no Chrome ou no Firefox. A API responde em `http://localhost:3333`, e os e-mails enviados aparecem em `http://localhost:8025`.

### Testes

```sh
pnpm build                              # os testes usam o pacote contracts compilado
pnpm --filter @oberon/api test:unit     # regras e casos de uso, sem banco
pnpm test                               # tudo, com o PostgreSQL do Docker
```

Os testes de integração recriam o banco `oberon_test` a cada execução.

O caminho completo, do cadastro ao relatório, também é testado no navegador contra a API real:

```sh
pnpm build
pnpm --filter @oberon/web exec playwright install chromium   # só na primeira vez
pnpm --filter @oberon/web test:e2e
```

## Versão antiga

### 🚀 Principais Tecnologias

- [Node JS](https://nodejs.org/en/)
- [React JS](https://reactjs.org/)
- [React Native](https://reactnative.dev/)
- [Expo](https://expo.io/)
- [Express](https://expressjs.com/pt-br/)
- [Axios](https://github.com/axios/axios)
- [React Native Maps](https://github.com/react-native-maps/react-native-maps)
- [Styled-components](https://styled-components.com/)
- [Leaflet](https://leafletjs.com/)
- [React Leaflet](https://react-leaflet.js.org/)
- [MongoDB](https://www.mongodb.com/)
- [TypeORM](https://typeorm.io/#/)
- [Typescript](https://www.typescriptlang.org/)
- [Yup](https://github.com/jquense/yup)
- [MaterialUI](https://mui.com/)

### 💊 Monorepo

- Server
- Web
- Mobile
