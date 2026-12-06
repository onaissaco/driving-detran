---
tags: [infraestrutura, vps, windows-server, iis, deploy, codex]
autor: Codex
atualizado: 2026-12-06
---

# Hospedagem no Windows Server

O usuario confirmou que sua VPS usa Windows Server. Este guia publica um site estatico no IIS; nao exige Docker, banco de dados ou processo Node permanente. Os comandos nao foram executados na VPS.

## 1. Preparar a VPS uma vez

Acesse a VPS pelo seu acesso habitual. Instale o Git for Windows pelo site oficial https://git-scm.com/download/win e Node.js 24 LTS pelo site https://nodejs.org/en/download. Reabra o PowerShell e confirme:

```powershell
git --version
node --version
npm.cmd --version
```

Abra PowerShell como administrador e habilite o IIS:

```powershell
Install-WindowsFeature Web-Server, Web-Static-Content, Web-Default-Doc, Web-Http-Errors, Web-Http-Logging, Web-Filtering, Web-Mgmt-Console
```

## 2. Clonar e compilar

Escolha uma pasta para os fontes. O exemplo usa `C:\apps\driving-detran` e publica em outra pasta, `C:\sites\driving-detran`:

```powershell
New-Item -ItemType Directory -Path C:\apps -Force
git clone https://github.com/onaissaco/driving-detran.git C:\apps\driving-detran
cd C:\apps\driving-detran
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\deploy-windows.ps1
```

Se o repositorio for privado, autentique o Git quando solicitado. Nao coloque token na URL nem em arquivos do projeto. O `ExecutionPolicy Bypass` acima vale apenas para o processo do script, sem mudar a politica permanente da maquina.

O script instala dependencias com `npm ci`, executa testes e build e copia apenas a saida de producao. Ele nao apaga arquivos do destino e mantem assets antigos para sessoes ja abertas. Os fontes e o cerebro ficam fora da pasta publicada. A configuracao `web.config` e copiada automaticamente pelo Vite para `dist` e pelo script para o IIS.

## 3. Criar o site IIS

No PowerShell como administrador, use uma porta livre. O exemplo usa 8080 para nao substituir um site existente na porta 80:

```powershell
Import-Module WebAdministration
New-Website -Name 'DriveSP' -Port 8080 -PhysicalPath 'C:\sites\driving-detran'
icacls 'C:\sites\driving-detran' /grant '*S-1-5-32-568:(OI)(CI)RX' /T
New-NetFirewallRule -DisplayName 'Drive SP HTTP 8080' -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow
Invoke-WebRequest http://localhost:8080/ -UseBasicParsing
```

A regra concede leitura ao grupo interno IIS_IUSRS pelo SID, independente do idioma do Windows. Abra tambem TCP 8080 no painel/firewall do provedor, caso exista. Visite `http://IP-DA-VPS:8080` no seu computador. Se o site ou a regra ja existirem, ajuste o existente no Gerenciador do IIS em vez de recria-los.

Para dominio e HTTPS: aponte o registro DNS A para o IP da VPS, configure o nome do host no binding do IIS, instale um certificado valido e adicione binding HTTPS na porta 443. Libere 443 no firewall do Windows e do provedor. O procedimento do certificado depende do dominio e do provedor; esses dados ainda nao foram informados. Nao sobrescreva bindings de outros sites.

## 4. Atualizar depois das alteracoes no GitHub

Para que **apenas `git pull`** tambem publique o site, habilite o hook versionado uma vez, somente no checkout da VPS:

```powershell
cd C:\apps\driving-detran
git config --local core.hooksPath .githooks
```

A partir dai:

```powershell
cd C:\apps\driving-detran
git pull --ff-only origin main
```

Quando o pull trouxer uma atualizacao, o hook `post-merge` executara `scripts/deploy-windows.ps1`: instala dependencias, testa, compila e publica em `C:\sites\driving-detran`. Isso executa o codigo do repositorio na VPS; habilite somente nesse repositorio autorizado. Leia o resultado ate aparecer a confirmacao de publicacao. Se a publicacao falhar, o Git ja tera atualizado os fontes, mas o site anterior permanece; corrija o erro e execute o script manualmente.

Para desativar a publicacao automatica: `git config --local --unset core.hooksPath`. Se usar outra pasta de publicacao, ajuste a configuracao do hook/script antes de habilitar.

Sem hook, atualize e publique manualmente:

```powershell
cd C:\apps\driving-detran
git pull --ff-only origin main
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\deploy-windows.ps1
```

Ou execute em um comando, com o pull incluido no script, **apenas se o hook estiver desativado** para evitar duas publicacoes:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File C:\apps\driving-detran\scripts\deploy-windows.ps1 -Pull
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
