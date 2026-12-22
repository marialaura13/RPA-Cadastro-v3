

## Instalação

Instale o Node.js 24 ou superior. No terminal, dentro desta pasta:

```sh
npm ci
npx playwright install chromium
```

## Configuração

Copie `.env.example` para `.env` e preencha `RPA_USUARIO` e `RPA_SENHA` com as credenciais fornecidas para o desafio.
```powershell
Copy-Item .env.example .env
```


## Execução

```sh
npm start
```


```sh
npm run check
```

A planilha e os logs ficam apenas no computador.
