# Como subir o Clube de Achadinhos na Hostinger

Este site usa **React + Vite + servidor Node.js (Express)** para que a integração oficial com a **API da Shopee**, a **sincronização automática de preços** e o **proxy seguro de fotos/vídeos** funcionem protegendo as suas chaves no servidor.

Por isso, na Hostinger ele deve ser publicado como **Aplicação Web Node.js** (planos Business, Cloud ou VPS com Node.js).

---

## 1. Preparar os arquivos

Você pode subir de duas formas:

- **Opção A — Via GitHub (mais fácil):** Envie este projeto para um repositório no GitHub (o `.gitignore` já evita enviar `node_modules` e `.env`) e conecte o repositório na Hostinger.
- **Opção B — Via arquivo ZIP:** Compacte todos os arquivos da pasta do projeto **exceto** a pasta `node_modules` (e sem nenhum arquivo `.env`) e faça upload no painel da Hostinger.

---

## 2. Configurar no hPanel da Hostinger (Node.js Web App)

No painel da Hostinger (**Sites > Adicionar site > Node.js Web App**):

- **Versão do Node.js:** `20` ou `22` (LTS)
- **Comando de Build:** `npm run build`
- **Comando de Inicialização (Start):** `npm start`
- **Arquivo de entrada (se pedido):** `server.js`

---

## 3. Cadastrar as Variáveis de Ambiente na Hostinger

No painel da aplicação Node.js na Hostinger, abra **Variáveis de Ambiente** e cadastre:

| Variável | Valor |
| --- | --- |
| `NODE_ENV` | `production` |
| `APP_URL` | `https://seudominio.com.br` (seu domínio real) |
| `ADMIN_USERNAME` | Login escolhido para acessar a Área ADM |
| `ADMIN_PASSWORD` | Senha forte escolhida para acessar a Área ADM |
| `SHOPEE_APP_ID` | Seu AppID da Open API da Shopee |
| `SHOPEE_APP_SECRET` | Sua Senha (Secret) da Open API da Shopee |
| `GEMINI_API_KEY` | *(Opcional)* Para fallback de preços no Mercado Livre |

> **Dica:** Não precisa definir `PORT` manualmente se a Hostinger já injetar a porta automaticamente — o `server.js` lê `process.env.PORT` sozinho. Nunca coloque senhas no código-fonte; mantenha `ADMIN_USERNAME` e `ADMIN_PASSWORD` somente nas Variáveis de Ambiente.

---

## 4. Liberar seu domínio no Firebase (obrigatório para o login ADM)

Para o login com Google da **Área ADM** funcionar no seu domínio da Hostinger:

1. Acesse o [Firebase Console](https://console.firebase.google.com/) e abra o projeto do app.
2. Vá em **Authentication > Settings > Authorized domains** (Domínios autorizados).
3. Clique em **Add domain** e adicione o seu domínio da Hostinger (ex.: `seudominio.com.br` e `www.seudominio.com.br`).

---

## 5. Verificar se está tudo no ar

Depois de publicar, abra no navegador:

- `https://seudominio.com.br/api/health`

Se aparecer `"status":"ok"` e `"shopeeAffiliateApiConnected":true`, o site e a API da Shopee estão 100% conectados e prontos para receber tráfego!
