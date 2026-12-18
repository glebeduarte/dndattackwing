# Attack Wing · Construtor de legião

Construtor de legiões para **D&D Attack Wing**, refeito a partir do construtor oficial que ficava em `build.dndaw.com` e foi encerrado. É um app estático (React + TypeScript + Vite), sem banco de dados: as 155 criaturas e os 418 upgrades vêm em JSON dentro do próprio app, e as legiões ficam no navegador ou num link.

## O que faz

- Catálogo de criaturas e upgrades com busca no texto, filtros por coleção, elemento, slot e custo, e ordenação.
- Legião com custo total, custo por criatura (base + upgrades) e uma linha de custo contra o limite escolhido (100 a 300 pts, ou sem limite).
- Equipar pelos botões numerados de cada upgrade, pela carta em destaque ou arrastando a carta até a criatura. Clicar num slot vazio filtra o catálogo para aquele tipo.
- Todas as regras do construtor original: slots extras (Pearl of Power, Veterans, Saddle of the Cavalier), slots alternativos, custos especiais (Breath Weapons pelo PWV, penalidades de elemento e de identificador, Helm of Leadership, Wealth of the Ancients), restrições de arma, armadura e escudo, artefatos (um por legião, conjuntos "of Tiamat" e "of Bahamut"), cartas únicas e o marcador Evil de Corruption.
- Cartão de manobras de voo e de solo em cada criatura.
- Link de compartilhamento em `/link/:code`, compatível com os links do site antigo.
- Legiões salvas no navegador, folha de legião para impressão em torneio e página própria de cada carta (`/card/creature/:uid`, `/card/upgrade/:uid`).
- Layout próprio para celular, com Catálogo, Legião e Carta em abas.

## Desenvolvimento

```bash
npm install
npm run dev      # servidor local
npm test         # testes do motor de regras
npm run build    # build de produção em dist/
```

## Publicação

O site oficial é https://dndattackwingbr.com, numa VPS própria. A branch `conta-supabase` é publicada sozinha lá em até 2 minutos (vite build com Node 22, servido pelo nginx: `/en` sai do `en.html`; as outras rotas tentam o arquivo e caem no `index.html`). Se a montagem falhar ou o site não abrir, a VPS volta para a versão anterior. A main não chega ao site.

A Vercel (dndattackwing.vercel.app) só redireciona tudo para dndattackwingbr.com (`vercel.json`). Não remova esse redirecionamento.

Antes de enviar: `npx tsc --noEmit -p .` e `npx vitest run`.

## Conta (Supabase, opcional)

Com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` definidas (veja `.env.example`), o portal ganha conta com e-mail e senha em `/conta`, nova senha em `/redefinir-senha` e o histórico de partidas em `/historico`. Sem elas, tudo fica no localStorage como antes e as telas de conta não aparecem no menu.

- Sem login: legiões, coleção (`aw:sorted`), configurações e partidas (`aw:matches`) ficam no navegador.
- Com login: legiões, coleção e configurações vão para as tabelas `legions`, `collections` e `user_settings`; cada partida do simulador vai para `matches` quando termina (ou como `abandonada` ao encerrar no meio).
- No primeiro login em cada navegador, o que está no localStorage sobe para a conta sem apagar nada daqui e sem duplicar (legião com o mesmo `local_id` ou o mesmo código não sobe). A chave `aw:cloud:<user_id>` guarda o que já foi enviado, para não trazer de volta o que foi apagado em outro aparelho.
- Código em `src/cloud/` (`client.ts`, `api.ts`, `sync.ts` com as regras de mesclagem e testes, `matchRecord.ts`).
- Supabase próprio na VPS (https://api.dndattackwingbr.com). A chave anon entra na hora da montagem; nunca vai para o código nem para um .env versionado. O banco não é alterado daqui: tabela ou coluna nova vai como SQL em `supabase/migrations/` e é aplicada na VPS.
- Os links dos e-mails (remetente nao-responda@dndattackwingbr.com) voltam para https://dndattackwingbr.com/conta e /redefinir-senha (/en/account e /en/reset-password em inglês). Login com Google ainda não está configurado.

## Estrutura

- `src/data/` dados das cartas extraídos do site original.
- `src/engine/` motor de regras (custos, legalidade, comandos de equipar, código do link) e seus testes.
- `src/ui/`, `src/pages/` interface.
- `public/icons/` ícones do jogo baixados do servidor original. Faltam `bank`, `disease` e `color-disease`, que aparecem como abreviação.
- `docs/captura/` a captura completa do site original: especificação do motor de regras, dados, schema e telas.

## Direitos

Ferramenta de fã, sem fins comerciais. D&D Attack Wing é da WizKids e da Wizards of the Coast; textos das cartas, nomes e ícones pertencem aos seus donos.
