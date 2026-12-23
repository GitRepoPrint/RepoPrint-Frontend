# RepoPrint Frontend

Frontend do RepoPrint: a "impressão digital" de um repositório GitHub, com Data Flow Diagram, ameaças STRIDE, riscos de privacidade
LINDDUN GO, métricas da equipa e relatório em PDF.

## Requisitos

Node.js 24 (a versão da imagem Docker) e pnpm (`corepack enable`).

## Arrancar

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

A análise sem login funciona só com o frontend. O login, os repositórios, o separador Team, o histórico e o código dos repositórios
privados precisam do backend, do Keycloak e das bases de dados: o mais simples é o `docker compose up --build` do repositório
`RepoPrint`.

A app é feita para computador: não há layout de telemóvel.

## Comandos

```bash
pnpm lint       # ESLint
pnpm test       # Vitest, sem rede
pnpm build      # compila e verifica os tipos
pnpm exec tsc --noEmit
```

## Variáveis

Lidas em runtime pelo servidor do Next; fora do Docker, em `.env.local`.

| Variável | Para quê |
| --- | --- |
| `APP_URL` | endereço da app que o browser vê (tem de bater com o `Origin`) |
| `BACKEND_URL` | backend, visto pelo servidor do Next |
| `KEYCLOAK_URL` | realm, visto pelo servidor do Next |
| `KEYCLOAK_PUBLIC_URL` | realm, visto pelo browser (login com GitHub) |
| `KEYCLOAK_CLIENT_SECRET`, `KEYCLOAK_ADMIN_CLIENT_SECRET` | secrets dos clients |
| `NEXT_PUBLIC_BACKEND_URL` | opcional, fixada no build: permite à análise sem login ler também o código |

## Páginas

| Onde | O quê |
| --- | --- |
| `/` | análise sem login de um repositório público: atividade, diagrama, STRIDE, LINDDUN e PDF |
| `/login`, `/signup` | conta RepoPrint (Keycloak), também com GitHub |
| `/repositories` | os teus repositórios, com o progresso da análise |
| `/repositories/<org>--<repo>` | Threat Modeling, DFD e Team; branch, submódulos, Scan Now, histórico, PDF |
| `.../dfd` | editor do diagrama em página inteira, com Save e Export SVG |
| `.../history` | análises guardadas |

Os repositórios `deti-org/payment-service` e os de demonstração mostram dados de exemplo. Os restantes mostram só dados reais; o que
não se sabe aparece como "Not available".

## Estrutura

```
src/
  app/           rotas (App Router) e rotas de API (auth, github, proxy para o backend)
  components/    componentes por ecrã; ui/ sobre Radix
  hooks/         DFD, repositórios, histórico
  lib/
    api/         contrato com o backend
    auth/        sessão e Keycloak
    dfd/         grafo, overview, vistas, layout e exportação (ver docs/dfd-schema.md no repo RepoPrint)
    github/      atividade do GitHub no browser
  stride/        motor STRIDE, falsos positivos e interface
  linddun/       motor LINDDUN GO, falsos positivos e interface
  styles/        CSS por área
  proxy.ts       protege /repositories/*
```

## Análise sem login e o GitHub

O browser chama o `api.github.com` sem token. A quota é de 60 pedidos por hora **por IP**, por isso numa rede partilhada (como a da
universidade) acaba depressa; a app diz a que horas volta. Os resultados ficam 10 minutos no `localStorage`.

A definição dos números de atividade existe também no backend (`app/services/github.py`): mudar nos dois sítios e nos testes.

## Diagrama e ameaças

O overview é inferido da configuração (compose, Dockerfiles, manifestos) e o backend acrescenta o nível do código. O STRIDE e o
LINDDUN correm no browser sobre esse grafo, sem o enviar para análise; só os falsos positivos ficam no backend.

Esta versão do Next.js tem APIs diferentes das anteriores: ver `node_modules/next/dist/docs/`.
