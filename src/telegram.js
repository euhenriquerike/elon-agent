import TelegramBot from 'node-telegram-bot-api';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import config from './config.js';
import db from './db.js';
import { generateDrafts } from './llm.js';
import { publishToLinkedIn } from './linkedin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMP_DIR = path.join(__dirname, '..', 'temp');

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
        `👋 Olá! Eu sou o **ELON**, seu agente de conteúdo inteligente para o LinkedIn.\n\n` +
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
      `Eu sou o seu agente de conteúdo autônomo para o LinkedIn.\n` +
      `Envie-me qualquer ideia de postagem (ideia bruta ou insights). Eu criarei o rascunho otimizado em minutos.\n\n` +
      `📸 **Imagens:** Se quiser anexar uma imagem à postagem, basta enviar a foto aqui no chat! Ela será salva automaticamente e anexada ao post final.`,
      { parse_mode: 'Markdown' }
    );
  });

  // Handler especial para recebimento de fotos/imagens
  bot.on('photo', async (msg) => {
    const chatId = msg.chat.id;
    const isAuthorized = String(chatId) === config.telegram.adminChatId;

    if (!isAuthorized) return;

    try {
      const session = await db.getSession(chatId);
      
      // Pega a foto de maior resolução enviada
      const photoArray = msg.photo;
      const bestPhoto = photoArray[photoArray.length - 1];
      const fileId = bestPhoto.file_id;

      await bot.sendMessage(chatId, '📥 Recebendo imagem e salvando localmente...');

      // Garante que o diretório temporário exista
      await fs.mkdir(TEMP_DIR, { recursive: true });

      // Faz o download usando a API nativa do TelegramBot
      const localPath = await bot.downloadFile(fileId, TEMP_DIR);
      
      // Atualiza a sessão com o caminho da imagem salva
      session.imagePath = localPath;
      await db.saveSession(chatId, session);

      await bot.sendMessage(
        chatId,
        `📸 **Imagem salva com sucesso!**\n` +
        `Caminho: \`${path.basename(localPath)}\`\n\n` +
        `Esta imagem será anexada quando você clicar para postar no LinkedIn.`,
        { parse_mode: 'Markdown' }
      );

      // Se já houver um rascunho de texto ativo, exibe o menu novamente atualizado
      if (session.draftLinkedIn) {
        await sendDraftMenu(chatId, session);
      }
    } catch (error) {
      console.error('[TELEGRAM] Erro ao baixar foto:', error);
      await bot.sendMessage(chatId, `❌ Erro ao salvar imagem: ${error.message}`);
    }
  });

  // Handler para mensagens normais (texto)
  bot.on('message', async (msg) => {
    // Ignora comandos e fotos (que têm handler específico)
    if (msg.text && msg.text.startsWith('/')) return;
    if (msg.photo) return;

    const chatId = msg.chat.id;
    const isAuthorized = String(chatId) === config.telegram.adminChatId;

    if (!isAuthorized) {
      if (!config.telegram.adminChatId) {
        bot.sendMessage(chatId, `Por favor, configure o \`TELEGRAM_ADMIN_CHAT_ID=${chatId}\` no seu \`.env\`.`, { parse_mode: 'Markdown' });
      }
      return;
    }

    const session = await db.getSession(chatId);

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
    if (!idea) return;

    session.state = 'generating';
    session.rawInput = idea;
    await db.saveSession(chatId, session);

    const loadingMsg = await bot.sendMessage(chatId, '⚡ *ELON está processando...*\n\n1. Analisando tópicos virais e gerando rascunho do LinkedIn...', { parse_mode: 'Markdown' });

    try {
      // 1. Gera o rascunho de texto usando LLM (OpenAI ou Gemini)
      const drafts = await generateDrafts(idea);
      session.draftLinkedIn = drafts.draftLinkedIn;
      session.state = 'draft_created';
      session.createdAt = new Date().toISOString();
      
      await db.saveSession(chatId, session);

      // Apaga mensagem de carregamento
      await bot.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});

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
      if (action === 'post_linkedin') {
        await bot.sendMessage(chatId, '💼 Publicando no LinkedIn...');
        
        // Verifica se há imagem local anexada
        const hasImage = session.imagePath && await fs.access(session.imagePath).then(() => true).catch(() => false);
        const imageToPost = hasImage ? session.imagePath : '';

        const postId = await publishToLinkedIn(session.draftLinkedIn, imageToPost);
        await bot.sendMessage(chatId, `🎉 *Postado com sucesso no LinkedIn!*\nURN: \`${postId}\``, { parse_mode: 'Markdown' });
      } 
      
      else if (action === 'edit_linkedin') {
        session.state = 'waiting_edit_linkedin';
        await db.saveSession(chatId, session);
        await bot.sendMessage(chatId, `✍️ **Envie o novo texto para o LinkedIn:**\n_(all-lowercase, estruturado em blocos)_`, { parse_mode: 'Markdown' });
      } 
      
      else if (action === 'discard') {
        // Limpa o arquivo de imagem física se houver
        if (session.imagePath) {
          await fs.unlink(session.imagePath).catch(() => {});
        }

        await db.addToHistory({
          rawInput: session.rawInput,
          draftLinkedIn: session.draftLinkedIn,
          status: 'discarded'
        });
        await db.clearSession(chatId);
        await bot.sendMessage(chatId, '🗑️ Rascunho, imagem e sessão descartados. Pronto para a próxima ideia!');
      }

    } catch (error) {
      console.error(`[TELEGRAM] Erro na ação ${action}:`, error);
      await bot.sendMessage(chatId, `❌ *Falha ao publicar:* \n\nErro: ${error.message}`, { parse_mode: 'Markdown' });
    }
  });
}

/**
 * Envia o menu principal com os rascunhos de posts e botões inline
 */
async function sendDraftMenu(chatId, session) {
  const hasImage = session.imagePath ? 'Sim ✅' : 'Não ❌ (envie uma foto no chat para anexar)';

  const text = 
    `✍️ **RASCUNHO GERADO PELO ELON**\n\n` +
    `💼 **LINKEDIN:**\n` +
    `\`\`\`\n` +
    `${session.draftLinkedIn}\n` +
    `\`\`\`\n` +
    `📸 **Imagem Anexada:** ${hasImage}`;

  const keyboard = {
    inline_keyboard: [
      [
        { text: '💼 Postar no LinkedIn', callback_data: 'post_linkedin' }
      ],
      [
        { text: '📝 Editar LinkedIn', callback_data: 'edit_linkedin' },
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
