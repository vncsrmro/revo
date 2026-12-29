# Contador da FURIA no REVO

O cartão fica abaixo de **FURIA campeã**. O servidor lê a [agenda da FURIA no HLTV](https://www.hltv.org/team/8297/furia) e seleciona a partida futura mais próxima com horário. O cliente usa o relógio do servidor e mostra a data no fuso local. Não exige chave, migração de banco ou tarefa de cron.

## Antes de publicar

1. Use a branch com a alteração ou faça o merge na base de implantação.
2. Execute o diagnóstico com Bun no mesmo ambiente de rede do processo do REVO. Ele usa a mesma consulta e o mesmo leitor de HTML do servidor. Na raiz do repositório, rode

   ~~~sh
   bun apps/server/scripts/check-furia.ts
   ~~~

3. Se a produção só tiver o binário do REVO, gere o diagnóstico em uma máquina com o repositório. O arquivo gerado só precisa de Bun para rodar. Transfira para o ambiente do serviço e execute com `bun check-furia.js`.

   ~~~sh
   bun build apps/server/scripts/check-furia.ts --target=bun --outfile check-furia.js
   ~~~

   Em Docker, se a imagem tiver Bun, também é possível executar a partir do host em um shell Linux. Substitua `NOME_DO_CONTAINER` pelo nome real.

   ~~~sh
   docker exec -i NOME_DO_CONTAINER bun - < check-furia.js
   ~~~

## Resultado esperado

| Saída | Significado e ação |
| --- | --- |
| `OK EMPTY` | O HLTV informou que não há jogo agendado. O cartão deve exibir “Aguardando definição”. |
| `OK MATCH` | Confira na página indicada o horário em UTC e o adversário. No REVO, compare após converter para o horário local. |
| `FAIL ENOTFOUND` ou `EAI_AGAIN` | Verifique a resolução de DNS para `www.hltv.org` dentro do ambiente do serviço. |
| `FAIL HLTV_TIMEOUT` | Confira conectividade HTTPS de saída na porta 443 e latência. A consulta tem limite de 7 segundos. |
| `FAIL HLTV_HTTP_403` ou `HLTV_HTTP_429` | O HLTV recusou ou limitou a consulta. Respeite o bloqueio. Aguarde ou use uma fonte autorizada antes de contar com a atualização automática. |
| `FAIL HLTV_FORMAT` | A página não confirmou uma agenda vazia nem apresentou jogo reconhecível. Confira se mudou o HTML, se o horário está indefinido ou se houve uma página intermediária. Revise o leitor em `apps/server/src/helpers/furia-match.ts` e seus testes. |

O comando termina com código 0 nos dois casos de sucesso e 1 em falhas. Um teste com agenda vazia não valida o formato de uma futura partida. Repita quando o HLTV anunciar a próxima.

## Implantação e conferência

- Atualize o servidor e o cliente web a partir do mesmo commit pelo fluxo habitual da hospedagem. A rota nova é `others.furiaMatch`. Para gerar o cliente, rode `bun install --frozen-lockfile` na raiz e `bun run build` em `apps/client`. Publique o conteúdo de `apps/client/dist` pelo método atual e preserve os arquivos existentes de `/furia/`, inclusive a foto do FalleN.
- O Dockerfile da raiz copia binários pré-compilados. Se usar essa imagem, regenere o binário Linux da implantação com o código atualizado antes de montar a imagem. O script `apps/server/build/build.ts` referenciado pelo pacote do servidor não está nesta cópia do Git. Use o processo de empacotamento mantido pelo responsável da hospedagem.
- Reinicie o serviço atualizado pelo gerenciador habitual e recarregue o REVO. Confira o cartão, o link e o logo. Não é preciso publicar um novo instalador do Windows para este recurso web.
- Com o cartão aberto, o servidor compartilha a consulta por até 10 minutos por processo. No horário do jogo, o cartão consulta a próxima partida. Ao recuperar o foco ou a rede, o cliente pede a agenda ao servidor e respeita o cache.
- Em falha, procure `FURIA schedule unavailable` nos logs. Há nova tentativa em 2 minutos com o cliente ativo. O último jogo conhecido permanece com aviso enquanto estiver no futuro. Sem dado válido, o cartão oferece “Ver agenda no HLTV”. Uma indisponibilidade não confirma que a agenda está vazia.
- Para reverter, restaure cliente e servidor da versão anterior juntos. Não há dados persistidos pelo contador.
