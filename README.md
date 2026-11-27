<div align="center">

<img src="app/icon.svg" alt="Logo do Encontro dos Ares" width="96" height="96" />

# Encontro dos Ares

**Clima e qualidade do ar em Manaus, zona por zona.**

[![Site no ar](https://img.shields.io/badge/site-no%20ar-1f6f78?style=for-the-badge)](https://encontro-dos-ares.vercel.app)
![Next.js](https://img.shields.io/badge/Next.js-14-12353a?style=for-the-badge&logo=nextdotjs)
![Supabase](https://img.shields.io/badge/Supabase-banco%20e%20fun%C3%A7%C3%A3o-3ecf8e?style=for-the-badge&logo=supabase&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-deploy-000000?style=for-the-badge&logo=vercel)

**[Abrir o site](https://encontro-dos-ares.vercel.app)**

</div>

---

## Sobre o projeto

O nome vem do **Encontro das Águas**: aqui, o clima e a qualidade do ar se encontram na mesma tela.

Manaus convive com calor extremo e, nos meses de seca, com a fumaça das queimadas. Os dois afetam a saúde, principalmente de crianças, idosos e pessoas com problemas respiratórios. Mesmo assim, é difícil achar informação de qualidade do ar **por região da cidade**. Este app junta os dados que já existem de forma simples e dá uma recomendação clara para cada situação.

Projeto de extensão universitária do curso de Ciência da Computação.

## O que o app mostra

### Aba Clima
- Temperatura atual com um **termômetro colorido** que sobe conforme esquenta
- Sensação térmica, máxima e mínima do dia
- Umidade, vento (com rajadas), índice UV, chuva e nuvens
- Previsão de temperatura das próximas 12 horas
- Escolha da **zona da cidade**: Centro-Sul, Sul, Oeste, Centro-Oeste, Norte e Leste

### Aba Qualidade do ar
- **Termômetro do AQI**: verde no topo (ar bom) até roxo escuro embaixo (perigoso), com um marcador que mostra onde a zona está
- Classificação e recomendação de saúde para cada faixa
- PM2,5, PM10, ozônio, dióxido de nitrogênio, monóxido de carbono, dióxido de enxofre, poeira e aerossóis
- Índice das próximas 12 horas
- Só aparecem as **zonas que têm sensores de verdade** por perto. Onde não dá para medir, o app não mostra um número inventado.

### Escala usada (AQI)

| Faixa | Classificação |
|---|---|
| 0 a 50 | Boa |
| 51 a 100 | Moderada |
| 101 a 150 | Insalubre para grupos sensíveis |
| 151 a 200 | Insalubre |
| 201 a 300 | Muito insalubre |
| 301 a 500+ | Perigosa |

## Como funciona

```mermaid
flowchart LR
    U[Navegador] -->|clima e previsão| OM[Open-Meteo]
    U -->|/api/sensores| V[Next.js na Vercel]
    V --> F[Função sensores no Supabase]
    F -->|última coleta com menos de 15 min| DB[(Tabela leituras_ar)]
    F -->|senão, consulta| PA[PurpleAir]
    PA --> F
    F -->|grava a coleta| DB
```

- O **clima** e o ar do modelo regional vêm direto da [Open-Meteo](https://open-meteo.com).
- A **qualidade do ar por zona** vem de sensores da [PurpleAir](https://www.purpleair.com), lidos por uma função no Supabase.
- Um agendamento (`pg_cron`) chama a função **de 15 em 15 minutos**, com ou sem visitas. A função só consulta a PurpleAir se a última coleta tiver mais de 14 minutos, então o limite de uso da API não acaba, não importa quantas pessoas abram o site, e o banco forma um histórico contínuo.
- As leituras dos sensores baratos são corrigidas pela fórmula da EPA e convertidas em AQI.
- Cada sensor entra na zona de referência mais próxima, e sensores a mais de 8 km de qualquer zona são ignorados.

## Tecnologias

| Parte | O que foi usado |
|---|---|
| Site | JavaScript, React e Next.js 14 |
| Visual | CSS, fontes Sora e Public Sans, gráficos em SVG |
| Banco e coleta | Supabase (Postgres e Edge Function em TypeScript) |
| Hospedagem | Vercel |
| Dados | Open-Meteo, Copernicus CAMS e PurpleAir |

## Estrutura do projeto

```
app/
  page.js                 telas de clima e qualidade do ar
  layout.js, globals.css  estrutura e visual
  api/sensores/route.js   rota que lê os sensores
lib/
  openmeteo.js            chamadas à API e classificação do AQI
  zones.js                zonas de Manaus e coordenadas de referência
supabase/
  migrations/             SQL das tabelas
  functions/sensores/     função de coleta (TypeScript)
```

## Rodando na sua máquina

Precisa do [Node.js](https://nodejs.org) 18 ou superior.

```bash
npm install
cp .env.local.example .env.local   # depois preencha as variáveis
npm run dev
```

Abra `http://localhost:3000`.

### Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `SUPABASE_URL` | Endereço do seu projeto Supabase |
| `SUPABASE_ANON_KEY` | Chave pública (anon) do Supabase |

Sem essas variáveis o app abre normalmente, mas a aba de qualidade do ar usa só o modelo regional, sem os sensores.

> Nunca envie o `.env.local` ao GitHub. O `.gitignore` já bloqueia esse arquivo.

## Montando o seu próprio Supabase

1. Crie um projeto em [supabase.com](https://supabase.com).
2. No **SQL Editor**, rode o arquivo `supabase/migrations/001_leituras_ar.sql`.
3. Publique a função `sensores` com o código de `supabase/functions/sensores/index.ts`.
4. Ative a coleta automática rodando `supabase/migrations/002_coleta_agendada.sql` (troque o ID do projeto e a chave anon no arquivo).
5. Crie uma chave de leitura em [develop.purpleair.com](https://develop.purpleair.com) e guarde na tabela privada, trocando o valor:

```sql
insert into public.configuracao (chave, valor)
values ('purpleair_api_key', 'COLE-SUA-CHAVE-AQUI');
```

A tabela `configuracao` não tem política pública, então só a função consegue ler a chave.

## Limitações

- Os sensores PurpleAir são de baixo custo e não cobrem a cidade toda. Zonas sem sensor por perto não aparecem na aba de qualidade do ar.
- A previsão de 12 horas e as medições além de PM2,5 e AQI vêm de um modelo regional de cerca de 40 km e valem para a cidade inteira.
- As coordenadas das zonas são aproximadas.

## Próximos passos

- Gráficos com o histórico guardado no banco
- Alertas automáticos quando o ar piora
- Mapa com os sensores
- Reportes de queimadas feitos pela população

## Créditos dos dados

- Clima e previsão: [Open-Meteo](https://open-meteo.com)
- Qualidade do ar (modelo): [Copernicus Atmosphere Monitoring Service](https://atmosphere.copernicus.eu), via Open-Meteo
- Sensores: [PurpleAir](https://www.purpleair.com)
