# Amigo Secreto da Família 🎁

Site de amigo secreto da família com visual de Natal e Ano Novo. Cada pessoa entra pelo celular, se cadastra e, depois do sorteio, abre um presente na tela para descobrir quem tirou.

**No ar em:** https://amigo-secreto.fabricioguimaraes.com.br

## Como funciona

1. **Cadastro:** a pessoa escreve o nome, inventa 4 números (o PIN, que funciona como senha) e deixa 3 ideias de presente.
2. **Sorteio:** o organizador entra em `/admin` com a senha dele e toca em **Fazer o sorteio**. As inscrições fecham na hora.
3. **Revelação:** cada pessoa volta ao site, toca em **Já participo**, escolhe o nome, digita o PIN e abre o presente. Aparecem o nome de quem ela tirou e as ideias de presente dessa pessoa.

Detalhes:

- O sorteio forma um círculo embaralhado (cada um presenteia o próximo), então **ninguém tira a si mesmo**.
- **Nem o organizador vê os pares.** O admin mostra só quem se inscreveu.
- O PIN é guardado com hash (PBKDF2). Depois de 8 erros a pessoa fica bloqueada, e o organizador cria um PIN novo pelo admin.
- O celular lembra quem entrou, então quem volta no mesmo aparelho já cai direto na sua tela.
- Cada um pode completar ou mudar as próprias ideias de presente a qualquer momento, inclusive depois do sorteio. Quem tirou a pessoa vê a versão nova ao entrar de novo.
- No admin dá para remover alguém (antes do sorteio), criar PIN novo e desfazer o sorteio para refazer.

## Estrutura

```
public/          páginas estáticas
├── index.html   site da família
├── admin.html   área do organizador
├── styles.css
├── app.js       cadastro, entrada e revelação
├── admin.js
└── efeitos.js   luzes, neve, contagem regressiva e fogos
src/worker.js    API (Cloudflare Worker) com banco D1
wrangler.toml
```

As tabelas do banco são criadas sozinhas na primeira requisição.

## Publicar no Cloudflare

O banco D1 `amigo-secreto` já existe na conta e está ligado no `wrangler.toml`.

1. **Conecte o repositório:** Workers & Pages › Create › Import a repository › `amigo-secreto`.
   - Nome do Worker: **`amigo-secreto`**
   - Build command: deixe vazio
   - Deploy command: `npx wrangler deploy`
2. **Senha do organizador:** no Worker, Settings › Variables and Secrets › Add › tipo **Secret**, nome **`ADMIN_SENHA`**, valor = a senha que você quiser usar no `/admin`.
3. O domínio `amigo-secreto.fabricioguimaraes.com.br` é criado sozinho no deploy (está em `routes` no `wrangler.toml`).
4. A partir daí, cada push na `main` publica sozinho.

## Rodar localmente

```bash
echo 'ADMIN_SENHA="teste"' > .dev.vars
npx wrangler dev        # usa um D1 local, separado do de produção
```

## Zerar para o ano que vem

No admin, toque em **Desfazer sorteio** e remova as pessoas, ou rode no D1:

```sql
DELETE FROM participantes; DELETE FROM config;
```
