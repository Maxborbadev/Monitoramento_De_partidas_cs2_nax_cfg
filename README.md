# CENTRO DE COMANDO NAX-CS2

**Uma extensão do PhoneBox • um projeto NAX**

O Centro de Comando NAX-CS2 transforma o PhoneBox em uma segunda tela para acompanhar Counter-Strike 2. A ponte local recebe os dados permitidos pelo Game State Integration (GSI) e os entrega ao painel personalizado do PhoneBox.

> **O PhoneBox é obrigatório.** Este projeto não é um aplicativo independente: precisa do PhoneBox Agent no computador e do app PhoneBox no Android, conectados entre si. O projeto envia as informações para o PhoneBox; ele não substitui o app.

## O que o painel mostra

- Mapa, placar, fase e round atual.
- Imagem do mapa ativo e arte de espera quando não há partida ativa.
- Estado da C4, contador recebido do GSI ou estimativa aproximada, e possibilidade teórica de defuse com/sem kit.
- Dados disponíveis do jogador, como vida, colete, K/D, kills, assists, MVPs, score, dinheiro, arma, munição e ADR.
- Dados de aliados apenas quando o próprio GSI os disponibilizar.

O projeto não lê nem altera a memória do CS2, não injeta código no jogo e não automatiza ações. A visibilidade de dados de companheiros e da bomba depende do que o GSI entrega naquele modo. O monitoramento de hardware está pausado nesta versão.

O bridge é passivo, mas este projeto não declara compatibilidade ou aprovação da FACEIT. Antes de usá-lo com o Anti-Cheat ativo, confira as políticas atuais da plataforma.

## Requisitos

- Windows 11.
- Node.js 20.6 ou superior.
- Counter-Strike 2 instalado pela Steam.
- PhoneBox Agent instalado no PC e o app PhoneBox no Android, pareados e conectados.

## Instalação inicial — uma vez

1. Baixe ou clone este repositório para uma pasta permanente no computador.
2. Instale o Node.js 20.6 ou superior, se ainda não estiver instalado.
3. Dê dois cliques em **`Instalar-NAX-CS2.cmd`**. Ele cria o token local, instala a configuração GSI na pasta do CS2 e cria o atalho **Centro de Comando NAX-CS2** na área de trabalho.
4. No PhoneBox, adicione uma página com o widget **HTML personalizado** e salve-a. Depois dê dois cliques em `Sincronizar-Painel-NAX-CS2.cmd` para carregar o painel NAX nessa página.
5. Se o instalador não encontrar o CS2, copie `config/gamestate_integration_nax.cfg` para `game/csgo/cfg/` dentro da instalação do CS2.
6. Feche e abra o CS2 para carregar a configuração GSI.

O HTML já contém as imagens dos mapas e sincroniza o conteúdo com o widget salvo do PhoneBox. Se você adicionar ou trocar imagens na pasta `phonebox/assests/maps`, dê dois cliques em `Atualizar-Imagens-NAX-CS2.cmd` para incorporá-las e sincronizar o painel.

## Uso diário — sem comandos

- Dê dois cliques no atalho **Centro de Comando NAX-CS2** na área de trabalho, ou em `Iniciar-NAX-CS2.cmd` na pasta do projeto.
- O bridge inicia em segundo plano. O iniciador também tenta abrir o PhoneBox Agent se ele ainda não estiver ativo.
- Para encerrar somente o bridge NAX, dê dois cliques em `Parar-NAX-CS2.cmd`.

O atalho de início evita abrir uma janela de terminal e não cria uma segunda instância se o bridge já estiver em execução. O serviço fica ativo até você encerrá-lo ou desligar o computador.

## Atualizar a configuração do GSI

Se mudar o token, a porta ou o arquivo GSI, dê dois cliques novamente em `Instalar-NAX-CS2.cmd` e reinicie o CS2. O arquivo GSI fica em:

```text
<SteamLibrary>\steamapps\common\Counter-Strike Global Offensive\game\csgo\cfg\gamestate_integration_nax.cfg
```

O endpoint GSI fica em `http://127.0.0.1:3000/gsi`. Ele escuta somente no próprio computador por padrão; não encaminhe essa porta para a internet.

## Verificar o funcionamento

Com o iniciador aberto, estes endereços locais mostram o estado do bridge:

- `http://127.0.0.1:3000/health` — serviço e último pacote recebido.
- `http://127.0.0.1:3000/gsi/status` — contagem e horário dos pacotes GSI.
- `http://127.0.0.1:3000/gsi/state` — estado normalizado mais recente.
- `http://127.0.0.1:3000/phonebox/status` — conexão com o PhoneBox.

Os registros do iniciador ficam em `logs/nax-output.log` e `logs/nax-error.log`.

## Como funciona

1. O CS2 envia pacotes GSI autenticados para o bridge local em Node.js.
2. O bridge valida o token e o identificador do CS2, combina atualizações parciais e normaliza os campos recebidos.
3. O bridge publica as mudanças no agente PhoneBox local.
4. O HTML personalizado do PhoneBox atualiza o painel no Android.

O painel mostra somente dados recebidos. O GSI pode omitir a lista de aliados em partidas ativas e não fornece necessariamente o tempo exato da bomba. Quando isso ocorre, a C4 usa um contador aproximado iniciado na detecção do plantio, claramente identificado no painel. O tempo de defuse considera apenas 5 s com kit ou 10 s sem kit e não estima deslocamento até a bomba.

## Arquivos principais

```text
bridge/                  Recepção GSI, normalização, bomba e envio ao PhoneBox
config/                  Exemplo público da configuração GSI
hardware/                Coletores existentes; monitoramento pausado
phonebox/nax-cs2.html    Painel NAX para o widget HTML personalizado
phonebox/assests/maps/  Imagens de fundo dos mapas e estado de espera
scripts/                 Configuração, instalação e execução no Windows
tests/                   Testes automatizados do bridge e normalização
```

## Desenvolvimento e testes

O projeto não usa dependências npm de terceiros. Para desenvolver ou executar a suíte de validação manualmente:

```powershell
npm run check
npm test
npm start
```

Para incorporar artes novas ao HTML independente do PhoneBox:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\embed-map-backgrounds.ps1
```

Depois atualize o conteúdo do widget HTML no PhoneBox.

## Publicação no GitHub

O `.gitignore` exclui `node_modules`, logs, `.env` e `config/gamestate_integration_nax.cfg`, que contém o token privado. **Não remova essas exclusões nem publique o token.** O arquivo `config/gamestate_integration_nax.cfg.example` não contém o token local e pode ser versionado.

O Centro de Comando NAX-CS2 é identificado no painel, na documentação e nos atalhos como um projeto da marca **NAX**.
