import TelegramBot from 'node-telegram-bot-api';
import config from './config.js';
import db from './db.js';
import { generateDrafts } from './llm.js';
import { generateUgcImage } from './image.js';
import { publishToTwitter } from './twitter.js';
import { publishToLinkedIn } from './linkedin.js';

let bot = null;

export function initTelegramBot() {
  if (!config.telegram.token) {
    console.error('[TELEGRAM] Erro: TELEGRAM_BOT_TOKEN não configurado.');
    return;
  }

  // Inicializa o bot com Polling ativo
  bot = new TelegramBot(config.telegram.token, { polling: true });
  console.log('[TELEGRAM] Bot de Telegram iniciado com polling ativo.');

  // Handler para o comando /start
  bot.onText(/\/start/, async (msg) => {
    const chatId = msg.chat.id;
    const isAuthorized = String(chatId) === config.telegram.adminChatId;

    if (!config.telegram.adminChatId) {
      await bot.sendMessage(
        chatId,
        `👋 Olá! Eu sou o **ELON**, seu agente de conteúdo inteligente.\n\n` +
        `Para garantir a segurança, você precisa configurar seu Chat ID nas variáveis de ambiente.\n` +
        `Seu Chat ID atual é: \`${chatId}\`\n\n` +
        `Adicione a seguinte linha ao seu arquivo \`.env\`:\n` +
        `\`TELEGRAM_ADMIN_CHAT_ID=${chatId}\`\n\n` +
        `Depois, reinicie o servidor para que possamos começar!`,
        { parse_mode: 'Markdown' }
      );
      return;
    }

    if (!isAuthorized) {
      await bot.sendMessage(
        chatId,
        `❌ Acesso não autorizado.\n` +
        `Este bot é privado. Seu Chat ID é: \`${chatId}\`.`
      );
      return;
    }

    await db.clearSession(chatId);
    await bot.sendMessage(
      chatId,
      `🚀 **Bem-vindo ao ELON!**\n\n` +
      `Eu sou o seu agente de conteúdo autônomo.\n` +
      `Envie-me qualquer ideia de postagem (ideia bruta, insights de voz ou notícias) e eu cuidarei do resto: ` +
      `pesquisa, rascunhos virais para o X/LinkedIn e geração de imagem UGC fotorrealista.`,
      { parse_mode: 'Markdown' }
    );
  });

  // Handler para mensagens normais
  bot.on('message', async (msg) => {
    // Ignora comandos
    if (msg.text && msg.text.startsWith('/')) return;

    const chatId = msg.chat.id;
    const isAuthorized = String(chatId) === config.telegram.adminChatId;

    if (!isAuthorized) {
      // Ignora silenciosamente ou notifica se a configuração estiver pendente
      if (!config.telegram.adminChatId) {
        bot.sendMessage(chatId, `Por favor, configure o \`TELEGRAM_ADMIN_CHAT_ID=${chatId}\` no seu \`.env\`.`, { parse_mode: 'Markdown' });
      }
      return;
    }

    const session = await db.getSession(chatId);

    // Se o bot estiver aguardando edição de texto para o X
    if (session.state === 'waiting_edit_x') {
      session.draftX = msg.text;
      session.state = 'draft_created';
      await db.saveSession(chatId, session);
      await bot.sendMessage(chatId, `✅ Rascunho do X atualizado com sucesso!`);
      await sendDraftMenu(chatId, session);
      return;
    }

    // Se o bot estiver aguardando edição de texto para o LinkedIn
    if (session.state === 'waiting_edit_linkedin') {
      session.draftLinkedIn = msg.text;
      session.state = 'draft_created';
      await db.saveSession(chatId, session);
      await bot.sendMessage(chatId, `✅ Rascunho do LinkedIn atualizado com sucesso!`);
      await sendDraftMenu(chatId, session);
      return;
    }

    // Caso contrário, trata como uma nova ideia bruta
    const idea = msg.text;
    if (!idea) {
      await bot.sendMessage(chatId, 'Por favor, envie-me uma mensagem de texto com sua ideia.');
      return;
    }

    session.state = 'generating';
    session.rawInput = idea;
    await db.saveSession(chatId, session);

    const loadingMsg = await bot.sendMessage(chatId, '⚡ *ELON está processando...*\n\n1. Gerando posts virais para X e LinkedIn...\n2. Criando imagem fotorrealista estilo UGC...', { parse_mode: 'Markdown' });

    try {
      // 1. Gera os rascunhos de texto usando LLM (OpenAI ou Gemini)
      const drafts = await generateDrafts(idea);
      session.draftX = drafts.draftX;
      session.draftLinkedIn = drafts.draftLinkedIn;

      // 2. Gera a imagem realista UGC usando DALL-E 3
      // Usamos o rascunho do LinkedIn (geralmente mais completo) para guiar o DALL-E 3
      const imageResult = await generateUgcImage(drafts.draftLinkedIn);
      session.imageUrl = imageResult.imageUrl;
      session.imagePath = imageResult.localPath;

      session.state = 'draft_created';
      session.createdAt = new Date().toISOString();
      await db.saveSession(chatId, session);

      // Apaga mensagem de carregamento e envia a imagem gerada
      await bot.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});
      
      // Envia a imagem UGC
      await bot.sendPhoto(chatId, session.imagePath, {
        caption: '📸 **Imagem UGC gerada pelo DALL-E 3 (iPhone 15 Pro, luz natural)**',
        parse_mode: 'Markdown'
      });

      // Envia o menu com os rascunhos e botões
      await sendDraftMenu(chatId, session);

    } catch (error) {
      console.error('[TELEGRAM] Erro no pipeline de geração:', error);
      await bot.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});
      await bot.sendMessage(
        chatId,
        `❌ *Erro ao processar sua ideia:*\n\`\`\`\n${error.message}\n\`\`\`\nPor favor, verifique seus limites de API e chaves no arquivo \`.env\`.`,
        { parse_mode: 'Markdown' }
      );
      session.state = 'idle';
      await db.saveSession(chatId, session);
    }
  });

  // Handler para botões interativos (Callback Queries)
  bot.on('callback_query', async (callbackQuery) => {
    const chatId = callbackQuery.message.chat.id;
    const action = callbackQuery.data;
    const isAuthorized = String(chatId) === config.telegram.adminChatId;

    if (!isAuthorized) return;

    const session = await db.getSession(chatId);
    
    // Responde ao clique imediatamente para tirar o "loading" do botão
    await bot.answerCallbackQuery(callbackQuery.id);

    try {
      if (action === 'post_x') {
        await bot.sendMessage(chatId, '🐦 Publicando no X (Twitter)...');
        await publishToTwitter(session.draftX, session.imagePath);
        await bot.sendMessage(chatId, '🎉 *Postado com sucesso no X (Twitter)!*', { parse_mode: 'Markdown' });
      } 
      
      else if (action === 'post_linkedin') {
        await bot.sendMessage(chatId, '💼 Publicando no LinkedIn...');
        await publishToLinkedIn(session.draftLinkedIn, session.imagePath);
        await bot.sendMessage(chatId, '🎉 *Postado com sucesso no LinkedIn!*', { parse_mode: 'Markdown' });
      } 
      
      else if (action === 'post_both') {
        await bot.sendMessage(chatId, '🚀 Publicando no X e no LinkedIn...');
        
        let xSuccess = false;
        let linkedinSuccess = false;

        try {
          await publishToTwitter(session.draftX, session.imagePath);
          xSuccess = true;
        } catch (err) {
          await bot.sendMessage(chatId, `❌ Erro no X (Twitter): ${err.message}`);
        }

        try {
          await publishToLinkedIn(session.draftLinkedIn, session.imagePath);
          linkedinSuccess = true;
        } catch (err) {
          await bot.sendMessage(chatId, `❌ Erro no LinkedIn: ${err.message}`);
        }

        if (xSuccess && linkedinSuccess) {
          await bot.sendMessage(chatId, '🚀 *Publicado com sucesso em AMBAS as redes!*', { parse_mode: 'Markdown' });
        } else if (xSuccess || linkedinSuccess) {
          await bot.sendMessage(chatId, '⚠️ Publicação realizada parcialmente. Verifique as mensagens de erro acima.');
        }
      } 
      
      else if (action === 'regen_image') {
        const loadingMsg = await bot.sendMessage(chatId, '🔄 Regerando imagem UGC com DALL-E 3...');
        const imageResult = await generateUgcImage(session.draftLinkedIn);
        session.imageUrl = imageResult.imageUrl;
        session.imagePath = imageResult.localPath;
        await db.saveSession(chatId, session);

        await bot.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});
        await bot.sendPhoto(chatId, session.imagePath, {
          caption: '📸 **Nova Imagem UGC gerada!**',
          parse_mode: 'Markdown'
        });
        await sendDraftMenu(chatId, session);
      } 
      
      else if (action === 'edit_x') {
        session.state = 'waiting_edit_x';
        await db.saveSession(chatId, session);
        await bot.sendMessage(chatId, `✍️ **Envie o novo texto para o X (Twitter):**\n_(all-lowercase, max 280 caracteres)_`, { parse_mode: 'Markdown' });
      } 
      
      else if (action === 'edit_linkedin') {
        session.state = 'waiting_edit_linkedin';
        await db.saveSession(chatId, session);
        await bot.sendMessage(chatId, `✍️ **Envie o novo texto para o LinkedIn:**\n_(all-lowercase, estruturado em blocos)_`, { parse_mode: 'Markdown' });
      } 
      
      else if (action === 'discard') {
        await db.addToHistory({
          rawInput: session.rawInput,
          draftX: session.draftX,
          draftLinkedIn: session.draftLinkedIn,
          status: 'discarded'
        });
        await db.clearSession(chatId);
        await bot.sendMessage(chatId, '🗑️ Rascunho e sessão descartados. Pronto para a próxima ideia!');
      }

    } catch (error) {
      console.error(`[TELEGRAM] Erro na ação ${action}:`, error);
      await bot.sendMessage(chatId, `❌ *Falha na ação:* \`${action}\`\n\nErro: ${error.message}`, { parse_mode: 'Markdown' });
    }
  });
}

/**
 * Envia o menu principal com os rascunhos de posts e botões inline
 */
async function sendDraftMenu(chatId, session) {
  const text = 
    `✍️ **RASCUNHOS GERADOS PELO ELON**\n\n` +
    `🐦 **X / TWITTER (com imagem):**\n` +
    `\`\`\`\n` +
    `${session.draftX}\n` +
    `\`\`\`\n\n` +
    `💼 **LINKEDIN (com imagem):**\n` +
    `\`\`\`\n` +
    `${session.draftLinkedIn}\n` +
    `\`\`\``;

  const keyboard = {
    inline_keyboard: [
      [
        { text: '🐦 Postar no X', callback_data: 'post_x' },
        { text: '💼 Postar no LinkedIn', callback_data: 'post_linkedin' }
      ],
      [
        { text: '🚀 Postar em Ambos', callback_data: 'post_both' }
      ],
      [
        { text: '📝 Editar X', callback_data: 'edit_x' },
        { text: '📝 Editar LinkedIn', callback_data: 'edit_linkedin' }
      ],
      [
        { text: '🔄 Regerar Imagem', callback_data: 'regen_image' },
        { text: '❌ Descartar', callback_data: 'discard' }
      ]
    ]
  };

  await bot.sendMessage(chatId, text, {
    parse_mode: 'Markdown',
    reply_markup: keyboard
  });
}

export default { initTelegramBot };
