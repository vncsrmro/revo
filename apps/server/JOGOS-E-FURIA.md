# Jogos, overlay e Central da FURIA

## O que atualizar

O cliente web e o servidor usam os tipos de `packages/shared` deste mesmo commit. Atualize os três juntos pelo processo habitual. O overlay e a leitura do jogo ativo na Steam precisam do REVO Desktop para Windows 0.1.11. O cliente anterior ainda pode identificar alguns jogos pelas janelas disponíveis. Não há migração de banco.

Para gerar o instalador Windows na máquina de distribuição, use o projeto em `apps/revo-tauri`. Com Rust, WebView2 e o ambiente de compilação Tauri configurados, execute `npm ci` e `npm run tauri -- build --bundles nsis`. Use a chave de assinatura já associada ao atualizador do REVO no ambiente seguro de distribuição. Teste o instalador e a atualização antes de trocar o manifesto de produção. Não coloque chaves, tokens ou assinaturas privadas no Git.

## Jogos e overlay

1. Entre em uma sala de voz no Windows. Abra **Jogos e overlay** abaixo de Música.
2. O compartilhamento do jogo e o overlay começam desligados e têm controles independentes. O REVO salva a preferência por servidor e usuário neste dispositivo.
3. Com compartilhamento habilitado, o cliente verifica a cada 12 segundos o identificador de jogo ativo da Steam e os nomes de executáveis das janelas visíveis. Só um nome conhecido é enviado. O servidor registra o início da atividade na sala. Quem vê os participantes da sala pode ver o jogo. A duração começa na detecção e não representa o histórico da conta Steam.
4. O catálogo inicial fica em `packages/shared/src/games.ts`. O jogo reconhecido pela Steam tem prioridade. A miniatura de jogos com ID Steam vem da CDN da Steam e abre a página do jogo. Sem imagem disponível, aparece um controle. Não é necessário pedir login ou senha do jogador.
5. Com o overlay ativo, selecione um dos quatro cantos, tamanho de 75 a 150% e opacidade do texto de 25 a 100%. O fundo começa transparente e pode ser ajustado de 0 a 100%. Cada linha pode ser ocultada. Restaurar aparência conserva as escolhas de ativação e compartilhamento. A janela permanece sobre o monitor principal durante a chamada, inclusive fora de jogos. Use janela sem bordas se a tela cheia exclusiva ocultar o overlay. Ele não injeta código no jogo.

## Central da FURIA

O contador continua usando a [agenda do HLTV](https://www.hltv.org/team/8297/furia). Veja [como testar essa consulta](FURIA.md). A Central usa o PandaScore para as séries, os campeonatos com jogo marcado, os mapas e a transmissão. Se o HLTV estiver indisponível, o próximo jogo do PandaScore também alimenta o contador.

Configure estas variáveis apenas no ambiente do servidor.

| Variável | Valor |
| --- | --- |
| `REVO_PANDASCORE_TOKEN` | Token da conta PandaScore com acesso aos dados de Counter-Strike. |
| `REVO_PANDASCORE_TEAM` | ID numérico da equipe principal de Counter-Strike da FURIA no PandaScore. Confirme o time no cadastro desse provedor. O ID do HLTV pertence a outro serviço. |
| `REVO_PANDASCORE_MAPS` | Opcional. Use `1` para consultar também os detalhes dos mapas quando o plano permitir. |

A partir da raiz, no mesmo ambiente do serviço, execute

~~~sh
bun apps/server/scripts/check-furia.ts
bun apps/server/scripts/check-furia-center.ts
~~~

O segundo teste mostra a série atual ou mais recente, o adversário, o placar, os mapas retornados, o número de próximos jogos e a disponibilidade de transmissão. Não imprime o token. Confira se os dados são da equipe correta. Verifique credenciais em caso de 401, permissões do plano em caso de 403 e cota em caso de 429. Se houver apenas os resultados da série, confira o [acesso aos mapas](https://developers.pandascore.co/reference/get_csgo_matches_matchidorslug_games-1). O placar segue o ritmo do provedor. Não há garantia de pontuação por rodada em tempo real.

O cache é compartilhado por processo. O servidor consulta três listas por ciclo, mais uma consulta opcional de mapas. A validade é de 30 segundos em partida, 60 segundos fora dela e dois minutos após falha. O cliente consulta a central a cada 15 segundos durante um jogo e a cada minuto fora de jogo. Não há transmissão automática.

## Teste de aceitação antes de distribuir

- Entre com duas pessoas na mesma sala. Ative a atividade em uma delas, abra e feche um jogo suportado e confira o nome, a duração, o ícone e a remoção na outra conta.
- Valide que o overlay só aparece depois de habilitado. Confira clique através da janela, foco, fala, entrada e saída, microfone, faixa do REVO Music e fechamento ao sair da sala. Teste em uma partida em janela sem bordas.
- Abra a Central com o REVO conectado. O aviso aparece uma vez por horário nos últimos 15 minutos antes da partida. Para receber fora da janela, permita as notificações do sistema. O aplicativo precisa estar aberto.
- Durante uma série com transmissão YouTube ou Twitch disponível, uma pessoa com permissão para compartilhar tela clica em **Assistir juntos**. Outra pessoa da sala escolhe **Entrar na transmissão**. A indicação fica disponível enquanto a partida estiver ativa e a sala ocupada. Confira que outra sala não recebeu o convite. Cada player acompanha a transmissão ao vivo do provedor e pode ter latência diferente.
- Se o player externo recusar incorporação, use o link para assistir no navegador. Sem URL compatível, o app mostra a indisponibilidade.
