---
tags: [infraestrutura, vps, windows-server, iis, deploy, codex]
autor: Codex
atualizado: 2026-12-06
---

# Hospedagem no Windows Server

O usuario confirmou que sua VPS usa Windows Server e informou o checkout em `C:\Users\Administrator\Desktop\driving-detran`. Se ele ja estiver clonado, nao repita o clone; atualize com git pull. Este guia publica um site estatico no IIS; nao exige Docker, banco de dados ou processo Node permanente. Os comandos nao foram executados na VPS.

## 1. Preparar a VPS uma vez

Acesse a VPS pelo seu acesso habitual. Instale o Git for Windows pelo site oficial https://git-scm.com/download/win e Node.js 24 LTS pelo site https://nodejs.org/en/download. Reabra o PowerShell e confirme:

```powershell
git --version
node --version
npm.cmd --version
```

Antes de habilitar o IIS, confirme que ele nao iniciara um site padrao em 80/443, pois essas portas pertencem ao Caddy dos outros projetos. Se o IIS ja estiver instalado, pule esta etapa. Caso contrario, a instalacao deve ser planejada pelo administrador para evitar disputa com o proxy existente. O comando abaixo habilita os recursos, mas nao faz essa conciliacao automaticamente:

```powershell
Install-WindowsFeature Web-Server, Web-Static-Content, Web-Default-Doc, Web-Http-Errors, Web-Http-Logging, Web-Filtering, Web-Mgmt-Console
```

## 2. Clonar e compilar

Escolha uma pasta para os fontes. O exemplo usa `C:\Users\Administrator\Desktop\driving-detran` e publica em outra pasta, `C:\sites\driving-detran`:

```powershell
New-Item -ItemType Directory -Path C:\Users\Administrator\Desktop -Force
git clone https://github.com/onaissaco/driving-detran.git C:\Users\Administrator\Desktop\driving-detran
cd C:\Users\Administrator\Desktop\driving-detran
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\deploy-windows.ps1
```

Se o repositorio for privado, autentique o Git quando solicitado. Nao coloque token na URL nem em arquivos do projeto. O `ExecutionPolicy Bypass` acima vale apenas para o processo do script, sem mudar a politica permanente da maquina.

O script instala dependencias com `npm ci`, executa testes e build e copia apenas a saida de producao. Ele nao apaga arquivos do destino e mantem assets antigos para sessoes ja abertas. Os fontes e o cerebro ficam fora da pasta publicada. A configuracao `web.config` e copiada automaticamente pelo Vite para `dist` e pelo script para o IIS.

## 3. Criar o site IIS sem conflito de portas

As configuracoes locais consultadas documentam DanxUp em 3000, DanxUpProcess em 8090, Pedai em 3100/4100 e Apache/phpMyAdmin em 8080 (SSL em 4433). Caddy usa 80/443. Essas portas nao devem ser reutilizadas pelo Drive SP. Esta lista documental nao substitui a verificacao da VPS em execucao.

A primeira opcao do Drive SP e **3180**. No PowerShell como administrador, execute:

```powershell
cd C:\Users\Administrator\Desktop\driving-detran
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-iis.ps1
```

O script confere listeners TCP, todos os bindings do IIS (inclusive sites parados) e reservas de portas do Windows. Tenta 3180 e, se ocupada, a proxima livre ate 3199. Confirma o bind antes de criar o site e informa a porta realmente escolhida. Nao encerra processos nem altera bindings de outros projetos. Se DriveSP ja existir na mesma pasta, preserva seus bindings e os mostra; se apontar para outra pasta, interrompe sem modifica-lo.

Depois, visite o endereco informado, por exemplo `http://IP-DA-VPS:3180`. O script cria a permissao de leitura para IIS_IUSRS e a regra de firewall do Windows somente para a porta escolhida. Abra essa mesma porta TCP no painel/firewall do provedor, se houver. Para verificar novamente:

```powershell
Import-Module WebAdministration
Get-WebBinding -Name DriveSP | Select-Object protocol, bindingInformation
```

Nao inicie uma segunda instancia de Caddy nem reutilize 80/443. Se o IIS ainda nao estiver instalado, a habilitacao pode criar o site padrao na porta 80: confira com o administrador os bindings do Default Web Site antes de colocar o servico no ar, preservando o Caddy existente. Para dominio/HTTPS, integre o Drive SP ao proxy existente em uma configuracao especifica, depois de confirmar dominio e porta; isso nao foi executado nesta tarefa.

## 4. Atualizar depois das alteracoes no GitHub

Para que **apenas `git pull`** tambem publique o site, habilite o hook versionado uma vez, somente no checkout da VPS:

```powershell
cd C:\Users\Administrator\Desktop\driving-detran
git config --local core.hooksPath .githooks
```

A partir dai:

```powershell
cd C:\Users\Administrator\Desktop\driving-detran
git pull --ff-only origin main
```

Quando o pull trouxer uma atualizacao, o hook `post-merge` executara `scripts/deploy-windows.ps1`: instala dependencias, testa, compila e publica em `C:\sites\driving-detran`. Isso executa o codigo do repositorio na VPS; habilite somente nesse repositorio autorizado. Leia o resultado ate aparecer a confirmacao de publicacao. Se a publicacao falhar, o Git ja tera atualizado os fontes, mas o site anterior permanece; corrija o erro e execute o script manualmente.

Para desativar a publicacao automatica: `git config --local --unset core.hooksPath`. Se usar outra pasta de publicacao, ajuste a configuracao do hook/script antes de habilitar.

Sem hook, atualize e publique manualmente:

```powershell
cd C:\Users\Administrator\Desktop\driving-detran
git pull --ff-only origin main
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\deploy-windows.ps1
```

Ou execute em um comando, com o pull incluido no script, **apenas se o hook estiver desativado** para evitar duas publicacoes:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File C:\Users\Administrator\Desktop\driving-detran\scripts\deploy-windows.ps1 -Pull
```

O build e necessario porque o navegador recebe JavaScript compilado, nao os fontes TypeScript. Se um teste ou o build falhar, a etapa de copia nao e executada. Mantenha alteracoes de codigo no GitHub; nao edite manualmente o site publicado. Atualize a pagina ao concluir; os arquivos em `assets` possuem hash no nome e cache longo, enquanto o HTML tem cache de cinco minutos.

## Diagnostico

- Pagina nao abre: confira `Get-Website`, status do site, porta do binding, firewall do provedor e firewall do Windows.
- HTTP 403.14: confirme `index.html` e recurso Default Document no IIS.
- HTTP 401/403: confira permissoes de leitura e autenticacao anonima.
- HTTP 500.19: consulte o codigo detalhado no acesso local e valide a configuracao do IIS; nao exclua protecoes para contornar o erro.
- `npm` nao encontrado: reabra o terminal depois de instalar Node e confirme o PATH.
- Tela sem 3D: ative aceleracao grafica no navegador do jogador. O WebGL roda no dispositivo de quem joga, nao na GPU da VPS.
- `git pull` recusado: preserve as alteracoes locais e resolva a divergencia; nao use reset destrutivo.

Referencia de hospedagem estatica: https://learn.microsoft.com/en-us/iis/manage/creating-websites/scenario-build-a-static-website-on-iis.

Assinatura: Codex
