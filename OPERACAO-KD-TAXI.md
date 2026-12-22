# Versão unificada do KD TAXI

A base funcional do aplicativo é a revisão `03782ef`, com Expo 58, início/cancelamento de corrida, sons próprios e recuperação de chat. A revisão oficial em `origin/main` integra essa base ao servidor atual e às melhorias de identificação e aprovação de motoristas.

## Atualizar o Replit

No Shell, a partir do projeto:

```sh
git fetch origin main
git show origin/main:scripts/sync-replit.sh | bash
```

O sincronizador cria um arquivo de segurança verificado em `backups/`, preserva o estado anterior em uma branch e em stash e passa a usar a revisão oficial. Reinicie o workflow após terminar.

## Gerar APK

Use somente este comando, na raiz do projeto:

```sh
pnpm run apk:preview
```

Ele consulta `origin/main`, exige a mesma revisão e a árvore sem alterações, confere o projeto Expo, API, Firebase e os dois sons, verifica os tipos e inicia a compilação. O projeto Expo oficial é `@leomarkss/kd-taxi` (`5fb3cb5d-d1c2-4bf7-b2a7-aef44055f44a`); a API compartilhada é `api.kdtaxi.com.br`. A versão e a revisão aparecem no perfil do aplicativo.

Não há configuração Expo/EAS na raiz: elas pertencem a `artifacts/kd-taxi`. Arquivos de segurança, pastas de cópias antigas, dependências locais e saídas geradas ficam fora do arquivo enviado ao Expo. O Metro também exclui cópias de segurança.

## Banco e exclusão de contas

Antes da primeira publicação desta revisão, executar `lib/db/scripts/add-account-deletion.mjs` em ambiente com `DATABASE_URL`, na pasta `lib/db`. A migração é aditiva e idempotente. Contas excluídas perdem o acesso e saem da lista; corridas e mensagens permanecem. Contas com corridas ativas exigem concluir/cancelar a corrida antes da exclusão.

## Verificação de uma versão candidata

- Entrar como cliente e motorista; conferir tarifas de carro/moto.
- Motorista online: receber, aceitar, iniciar, finalizar e cancelar uma corrida de teste.
- Motorista offline: não receber chamadas novas.
- Chat aberto, em segundo plano e após reabrir: mensagens e contadores.
- Conferir som de corrida e som de chat em Android real.
- Conferir foto/veículo após aceite e aprovação administrativa de cadastros novos.
- No painel, excluir uma conta de teste sem corrida ativa e conferir a preservação do histórico.

A geração do APK e os testes automáticos não substituem essas verificações em aparelhos reais.

## Preparação dos dados e aprovações no painel Web

- Aprovações reúne motoristas com situação pendente, incluindo alterações de veículo. A navegação mostra a quantidade e todas as páginas exibem um aviso enquanto houver pendências. Novos IDs pendentes geram um aviso no painel aberto, conferidos a cada minuto e ao retornar à janela; não é uma notificação push com o navegador fechado.
- Configurações permite alterar a própria senha, informando a atual e repetindo a nova (12–128 caracteres). Outras sessões da conta são revogadas.
- A limpeza não ocorre automaticamente. Faça um backup do Neon antes de usar. Selecione corridas ou todos os dados de teste; tarifas são preservadas por padrão e podem ser incluídas explicitamente. Administradores são sempre preservados.
- A limpeza exige a senha atual e a frase LIMPAR DADOS, é limitada a cinco tentativas a cada 15 minutos e fica bloqueada com corridas aceitas/em andamento. A exclusão é permanente e transacional, incluindo mensagens e avaliações. No modo completo, clientes e motoristas (inclusive ocultos) são excluídos fisicamente e suas sessões são revogadas. A exclusão individual continua preservando o histórico.
- A rota antiga DELETE /admin/rides não permite contornar a confirmação.
- Validação manual: verificar a área de aprovações com motorista pendente; revisar, aprovar e ver o contador baixar; verificar nova pendência; alterar senha com divergência e senha atual errada; testar limpeza apenas em banco descartável com usuários, sessões, corridas e chats; conferir tarifas preservadas por padrão e todas as contas administrativas mantidas. Nunca executar limpeza no banco compartilhado apenas para validar a interface.

## Financeiro: taxa acrescentada à tarifa e recebimentos manuais

- A inicialização da API cria, em uma transação idempotente, quatro tabelas adicionais: platform_fee_settings, ride_financials, driver_settlements e platform_fee_audit. Não recalcula nem cobra corridas antigas. O esquema Drizzle inclui essas tabelas.
- Configuração inicial: cobrança desativada. Percentual preparado de 8,33% sobre a tarifa base, apenas para simulação até o administrador ativar. Moto de R$ 6 fica R$ 6,50 quando ativada. Arredondamento comercial ao centavo por corrida. Não é desconto da remuneração base do motorista.
- O orçamento público autenticado e a solicitação usam a taxa do servidor. Tarifa base, taxa em centavos e percentual aplicado são registrados juntos com a corrida, na mesma transação. Trocar o percentual ou desligar a cobrança depois não modifica as solicitações já registradas, mesmo que sejam concluídas após a mudança.
- Só corridas concluídas geram saldo devido. Corridas antigas sem registro financeiro ficam fora da cobrança. Canceladas/aguardando/aceitas/em andamento não geram débito. O motorista recebe o total do passageiro e repassa a taxa ao KD TAXI posteriormente. Dinheiro e Pix entram no mesmo controle manual.
- Financeiro mostra base, taxa gerada, recebimentos e saldo por motorista, incluindo contas ocultas que tenham histórico. Valores são calculados do banco; o navegador não define a dívida. Alterar configuração e registrar/anular acertos exige senha atual de administrador.
- A exclusão individual de conta com saldo financeiro pendente é bloqueada até o acerto. Recebimentos podem ser parciais; o servidor bloqueia valores maiores que o saldo e serializa lançamentos por motorista. Cada formulário tem referência única, evitando registrar duas vezes ao repetir o envio. Apenas registre dinheiro efetivamente recebido: não há gateway nem transferência automática nesta etapa.
- Correções anulam um registro com motivo e autor, sem apagá-lo; a dívida volta ao saldo. Últimos 100 registros aparecem no painel. Configurações alteradas ficam em trilha própria no banco.
- A limpeza de dados de teste também exclui acertos; corridas financeiras são removidas por cascata. Configuração da taxa e sua trilha são preservadas. Não usar essa limpeza depois de começar a operação real sem revisão e backup.
- Antes de ativar: informar motoristas sobre o repasse, comunicar a taxa aos passageiros e repetir uma corrida completa de cada categoria. O APK atual consulta o preço total na API; a apresentação detalhada da taxa no aplicativo pode ser ampliada numa próxima versão.
- Verificações: pnpm run test:finance (cálculos e PostgreSQL isolado com rotas HTTP reais, sem Neon); pnpm run test:security; tipos e builds. Testes cobrem lançamento gratuito, 8,33%, arredondamento, preservação de valores, cancelamentos, recebimentos parciais, anulação, envio repetido, excesso sobre saldo, senha incorreta e integridade do banco.

## Histórico por data no painel Web

A aba Histórico e o atalho Consultar dias anteriores na Visão geral permitem consultar hoje, ontem, últimos sete dias, mês atual ou um período personalizado de até 366 dias por consulta. A busca por passageiro, motorista ou trajeto aplica-se ao resumo, aos dias e à lista. Cada página lista até 25 corridas; dias sem movimento aparecem com zero.

O resumo de hoje também usa a meia-noite de Recife, independente do fuso do servidor. A consulta de estatísticas deixa de buscar fotos, senhas e dados pessoais desnecessários. O agrupamento usa a data da solicitação no fuso America/Recife, incluindo o dia final inteiro. Os status mostrados são os atuais: uma corrida solicitada ontem e concluída hoje compõe o valor do dia da solicitação. O total financeiro dessa tela corresponde ao preço das corridas concluídas, não ao saldo de comissão da plataforma. Disponibilidade de motoristas continua sendo um dado atual; não se reconstrói presença histórica a partir dessas corridas.

A rota GET /api/admin/history exige administrador. As consultas são limitadas ao período no banco, com índice de criação existente, sem fotos ou tokens e sem apagar dados. Resumo e paginação são lidos numa mesma transação consistente. Dados anteriormente excluídos pela limpeza não podem ser reconstruídos por este filtro. Nenhuma alteração nativa nem build novo é necessário.

Verificação: pnpm run test:history testa datas inválidas, virada à meia-noite de Recife, canceladas fora do faturamento, dias zerados, busca parametrizada e paginação em PostgreSQL isolado.

## Economia de dados e tarifa noturna local

- As estatísticas usam agregação no PostgreSQL; o painel consulta apenas seis corridas sem fotos na visão geral e apenas IDs para o aviso de aprovações. A autenticação de consultas GET e a revalidação do Socket.IO não transferem a coluna de foto. A sessão e as permissões continuam sendo conferidas no banco.
- A inicialização cria night_fare_settings e night_fare_audit de forma aditiva, transacional e idempotente. Não exclui dados nem altera tarifas locais existentes. A configuração começa desativada, com referência noturna de carro R$ 25, moto R$ 10, início 00:00, fim 05:00, fuso America/Recife. Ativar e ajustar na página Preços do painel.
- O início está incluído; às 05:00 já vale a tarifa diurna. A tarifa diurna continua sendo a regra local existente; destinos específicos mantêm seus próprios preços. A categoria sem tarifa diurna continua indisponível à noite. A taxa da plataforma é calculada depois da tarifa base.
- O preço é calculado com a hora do servidor e salvo quando o passageiro solicita a corrida. Aceitar, iniciar ou finalizar depois da virada não recalcula o preço. O app novo envia o total exibido; se a tarifa mudar antes da solicitação, a API retorna FARE_CHANGED sem criar corrida, e o app atualiza o orçamento para nova confirmação. APKs anteriores continuam compatíveis, mas não têm essa conferência adicional da prévia exibida.
- Fotos novas de cadastro/perfil/câmera passam por JPEG de até 320 px de largura, qualidade 60%, antes do envio. Fotos antigas não são modificadas. A dependência nativa expo-image-manipulator requer nova compilação do aplicativo se não estiver incluída no APK instalado; não distribuir essa alteração por atualização remota a binários sem o módulo.
- As mudanças na API/painel não exigem plano novo. Publicações usam os serviços existentes e suas franquias; testes são locais em PostgreSQL isolado, sem Neon. A exportação local Android/iOS verifica a compilação JavaScript, mas não gera nem instala APK/IPA.

## Usuários e aprovações em páginas

- O painel usa GET /admin/users com page, search, mode (all/client/driver) e pending (true/false). A consulta é exclusiva de administradores e sempre retorna no máximo 20 cadastros por página. Nome e telefone são pesquisados no banco; caracteres % e _ são tratados literalmente.
- Contagens e página compartilham uma transação de leitura consistente. Contas ocultas e administradores não entram nos resultados. A resposta não consulta nem expõe senha e token de push na projeção da lista; fotos são limitadas aos registros da página. Nenhuma conta é alterada por esta consulta.
- Filtros e busca voltam à primeira página. A busca aguarda 350 ms para reduzir requisições durante digitação; consultas substituídas são canceladas no navegador. A atualização automática continua na página atual. Após exclusões ou aprovações, a consulta é invalidada e páginas fora do intervalo são ajustadas.
- A rota legada GET /users permanece compatível com os aplicativos instalados. Não há mudança de esquema, alteração de tarifas ou nova compilação nativa exigida por esta melhoria.
- Antes da implementação de 14/11/2026 foram confirmados backup local do código (bundle verificado) e snapshot manual atual do banco no Neon. Detalhes no registro local BACKUP-E-PAGINACAO-20261114.md, fora do repositório.

## Chat em páginas e início leve

- GET /rides/:id/chat/page é autenticado e exclusivo dos participantes da corrida ou administrador. Retorna até 30 mensagens em ordem cronológica, nextCursor e, na primeira página, unreadCount. O cursor busca mensagens anteriores por horário e ID, preservando microssegundos do PostgreSQL; readId de outra corrida não é aceito como referência de leitura.
- O app novo usa páginas tanto ao abrir a conversa quanto ao reconectar. Mescla e ordena mensagens recebidas por HTTP e Socket.IO, sem duplicar IDs. Ao rolar para mensagens antigas, carrega a próxima página; falhas oferecem nova tentativa. O contador de não lidas usa contagem no banco, inclusive fora da página de 30 mensagens.
- GET /rides/:id/chat continua retornando o histórico em array para os APKs já instalados. Esses APKs só terão o chat paginado depois de atualizar o aplicativo. A exportação local Android/iOS valida código e recursos; não é uma nova instalação nem substitui testes em aparelhos.
- A inicialização carrega somente corridas waiting, accepted e in_progress. Históricos permanecem no banco, e as rotas de transição buscam uma corrida ausente sob demanda. Participantes do chat são consultados diretamente no banco por identificadores, sem fotos, inclusive para corridas antigas após reinício. O cache de chat sem consumidor foi removido.
- Usuários não excluídos, sessões válidas e tarifas continuam sendo carregados na inicialização porque outras rotas dependem desses dados. A melhoria não transforma toda a aplicação em múltiplas instâncias e não reduz o conteúdo da rota legada GET /rides; esses são escopos futuros.
- Sem alteração de esquema, exclusão de conversas ou alteração de tarifas. Testes locais cobrem paginação com horários empatados/microssegundos, chegada de mensagem entre páginas, contagem de não lidas, permissões, compatibilidade legada e início de corrida ativa após boot.

## APK 1.0.4 — som escolhido e melhorias integradas

- Versão Android 1.0.4, código 5. Reúne as melhorias oficiais até o chat paginado, fotos menores, conferência do orçamento antes de solicitar e limpeza dos avisos entregues no ícone.
- O alerta de corrida passa a usar o exemplo 27, harpa com eco duplo (5,41 segundos). O preview e o aplicativo usam o mesmo recurso; o player permanece disponível por sete segundos para não cortar a cauda do eco. O chat mantém seu próprio som.
- O arquivo continua com o nome ride_alert.wav e o canal ride_alerts_v2. A versão instalada do expo-notifications resolve o recurso por nome (android.resource://com.kdtaxi.app/raw/ride_alert), de modo que o APK novo substitui o áudio sem alterar o canal ou o envio da API. Escolhas de som/silenciamento feitas pelo usuário nas configurações do Android continuam prevalecendo. Não se apaga nem recria o canal para forçar uma preferência.
- Instalar como atualização e abrir o aplicativo para conferir permissão e registro push antes dos testes. Testar chamada com motorista online e aplicativo aberto, em segundo plano e fechado; confirmar que motorista offline não recebe novas chamadas e que chat continua com som separado. Conferir também tarifa, aceite, início, cancelamento, conclusão e mensagens antigas/não lidas.
- Esta entrega não inclui confirmação por SMS, autenticação administrativa em duas etapas nem migração do token para armazenamento seguro. Essas melhorias continuam pendentes e não devem ser apresentadas como concluídas pelo APK.

## APK 1.0.5 — sessão protegida e histórico em páginas

- Android código 6. Native usa expo-secure-store compatível com o SDK 58 para guardar apenas o token; Web continua com seu armazenamento existente. Não exige biometria para receber eventos em segundo plano. O plugin exclui as preferências protegidas do backup automático Android.
- Ao atualizar por cima do APK anterior, a sessão é copiada do AsyncStorage para o armazenamento protegido e só depois a cópia antiga é removida. Falhas nativas não fazem novos logins caírem em armazenamento comum. Login/logout/migração são serializados; logout registra um marcador sem segredo para impedir restauração se a exclusão protegida falhar. A sessão continua validada no servidor e pode expirar normalmente. O perfil, preferências e marcadores do chat continuam no armazenamento comum; esta entrega protege o token, não promete criptografar todos os dados locais.
- Minhas corridas usa GET /users/:id/rides/page, exclusivo da própria conta ou administrador, com até 20 corridas concluídas por página. Cursor por data/ID preserva microssegundos e usa parâmetros no banco. Total de corridas e soma de valores são agregados no banco na primeira página. Listagens não transferem fotos nem telefone. O painel inicial mostra as cinco últimas e oferece Ver todas as corridas. Rolagem, botão Carregar mais, atualização e nova tentativa ficam disponíveis na tela completa.
- Ao conectar/retornar/ficar online, o app solicita apenas corridas ativas por scope=active. A corrida que o passageiro estava acompanhando pode ser incluída por currentRideId para reconciliar término/cancelamento ocorrido offline, sempre sob a mesma verificação de visibilidade. Endpoints antigos sem esses parâmetros permanecem compatíveis com os APKs anteriores. Sem alteração de esquema nem limpeza de registros.
- Testar atualização por cima da 1.0.4, login já salvo, fechar/reabrir, logout/reabrir, entrar em outra conta, expiração de sessão, modo offline e retomada. No histórico, testar mais de 20 registros, total completo, fotos por iniciais, carregar mais, atualizar e falha de conexão. Confirmar solicitação/aceite/início/cancelamento/conclusão, chat e som 27. Testes locais não substituem aparelhos reais.
- Recuperação: base estável b4df164 e APK 1.0.4 preservados; backup bundle verificado fora do repositório. Reverter código da API mantendo os endpoints novos enquanto houver aparelhos com 1.0.5, ou publicar correção com versão Android superior. O Android pode impedir instalar o código 5 por cima do código 6; uma recuperação por reinstalação pode exigir sair/reinstalar/entrar novamente. Nunca apagar o banco para reverter esta entrega.
