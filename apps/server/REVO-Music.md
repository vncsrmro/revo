# REVO Music

Atualize cliente e servidor juntos. Para habilitar a busca por nome, ative a YouTube Data API v3 no Google Cloud, restrinja a chave a essa API, defina `REVO_YOUTUBE_API_KEY` no ambiente do processo do servidor e reinicie o servidor. Mantenha a chave fora do cliente e do Git.

Sem chave, cole um link público do YouTube ou de uma faixa do SoundCloud. Os atalhos para outros catálogos abrem buscas externas. A reprodução depende de o provedor permitir incorporar a faixa. Use apenas conteúdo autorizado.

Na sala de voz, abra Música e clique em Tocar. O bot aparece na lista de participantes da sala atual enquanto houver uma faixa na fila. Quem pode compartilhar tela pode adicionar faixas. A fila fica em memória até a sala esvaziar. Fechar a busca mantém o player aberto. O ícone de volume silencia o bot neste dispositivo e salva a preferência. Ensurdecer também interrompe a escuta.

O bot é uma sessão compartilhada. Cada cliente abre o player oficial visível, tenta iniciar a reprodução e acompanha a posição do servidor. Se o navegador bloquear o início automático, clique em reproduzir no player. Anúncios, travamentos e diferenças entre players podem causar atrasos. O cliente tenta corrigir desvios de 750 ms ou mais durante a reprodução. Sem duração conhecida, a troca é manual. Quem adicionou a faixa pode encerrá-la e a maioria da sala pode votar para pular.

Clique em REVO Music na sala para abrir os controles. Mover exige permissão de mover membros e acesso para entrar e compartilhar na sala de destino. A sala precisa ter participantes e estar sem fila ativa. A transferência preserva a posição e a fila, deixando votos e histórico na origem. Quem pode gerenciar usuários pode desconectar o bot e apagar a fila.
