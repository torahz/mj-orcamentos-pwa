# MJ Orçamentos

Aplicativo instalável de orçamentos, contratos, clientes e parcelas da MJ Serviços. O navegador mantém os dados no dispositivo. Depois do primeiro acesso ao build de produção, o aplicativo continua disponível sem conexão.

## Usar no Windows

Abra **Abrir MJ Orcamentos.cmd**. Na primeira execução, o arquivo instala as dependências pelo npm. Em seguida, abre o aplicativo no endereço [http://localhost:4173](http://localhost:4173). Mantenha o terminal aberto durante o uso local. Use Node.js 24 LTS.

Para desenvolvimento, execute `npm ci` e `npm run dev`. Para testar a instalação e o uso offline, execute `npm run build` e `npm run preview`. Use o mesmo endereço e a mesma porta entre sessões para acessar os mesmos dados.

Preencha os dados de emissão em **Ajustes → Empresa**. As abas **Layout**, **Numeração** e **Textos** controlam os padrões. Abra um orçamento e use **PDF / Imprimir** para salvar o documento pelo navegador.

## Instalar no celular

Abra o endereço HTTPS publicado. No Safari do iPhone ou iPad, use **Compartilhar → Adicionar à Tela de Início**. No Chrome do Android, use **Instalar aplicativo** ou **Adicionar à tela inicial**.

O projeto inclui o monograma original em `public/icons/logo-mj.svg`, PNGs de 192 e 512 px, ícone adaptável, ícone Apple de 180 px e 21 telas de abertura para iOS. Execute `npm run icons` para gerar novamente as imagens depois de alterar o SVG.

## Publicar com GitHub Desktop

1. No GitHub Desktop, escolha **File → Add local repository** e selecione a pasta `mj-orcamentos-pwa`.
2. Use **Publish repository** para criar o repositório remoto. Escolha a visibilidade conforme o acesso desejado e a disponibilidade do GitHub Pages no seu plano.
3. No repositório, abra **Settings → Pages**. Em **Build and deployment → Source**, selecione **GitHub Actions**.
4. Abra **Actions → Deploy to GitHub Pages** e acione **Run workflow**. Os pushes posteriores para `main` disparam a publicação.

O workflow usa o caminho indicado pelo GitHub Pages. Para reproduzir localmente o build de um repositório de projeto, defina `$env:BASE_PATH = '/mj-orcamentos-pwa/'` no PowerShell antes de rodar `npm run build`. [Configuração do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Conectar Google Drive

No Google Cloud, ative a **Google Drive API**, configure a tela de consentimento e crie um cliente OAuth do tipo **Aplicativo da Web**. Em **Origens JavaScript autorizadas**, cadastre as origens que vai usar, como `http://localhost:4173`, `http://localhost:5173` e a origem HTTPS do GitHub Pages, sem o caminho do repositório. Se o projeto estiver em teste, inclua sua conta entre os usuários de teste. [Modelo de token do Google](https://developers.google.com/identity/oauth2/web/guides/use-token-model)

Copie o **ID do cliente** terminado em `.apps.googleusercontent.com`. Em execução local, copie `.env.example` para `.env.local` e preencha `VITE_GOOGLE_CLIENT_ID`. No GitHub, crie a variável com o mesmo nome em **Settings → Secrets and variables → Actions → Variables** e execute o workflow novamente. O cliente web usa apenas o ID público.

No app, vá a **Ajustes → Sync e backup → Conectar Google Drive**. A sincronização usa a pasta de dados do aplicativo e mantém a alteração mais recente por registro, inclusive exclusões. Renove o acesso pelo app quando a sessão expirar. Dispositivos que criam documentos simultaneamente offline podem emitir o mesmo número. [Pasta de dados do Google Drive](https://developers.google.com/workspace/drive/api/guides/appdata)

## Backup JSON

Em **Ajustes → Sync e backup**, exporte um JSON para mover ou preservar seus dados. A importação mescla por identificador e atualiza os registros presentes no arquivo. Guarde o arquivo em lugar privado, pois ele inclui dados dos clientes e dos documentos. Use a exportação e a importação para migrar os dados do endereço local para o endereço publicado.
