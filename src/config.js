import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Carrega o .env localizado na raiz do projeto
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const config = {
  port: process.env.PORT || 8080,
  nodeEnv: process.env.NODE_ENV || 'development',
  telegram: {
    token: process.env.TELEGRAM_BOT_TOKEN,
    adminChatId: process.env.TELEGRAM_ADMIN_CHAT_ID ? String(process.env.TELEGRAM_ADMIN_CHAT_ID) : null
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY
  },
  llmProvider: process.env.TEXT_LLM_PROVIDER || 'openai',
  linkedin: {
    accessToken: process.env.LINKEDIN_ACCESS_TOKEN,
    personUrn: process.env.LINKEDIN_PERSON_URN
  }
};

// Validação básica
export function validateConfig() {
  const missing = [];

  if (!config.telegram.token) missing.push('TELEGRAM_BOT_TOKEN');
  
  if (config.llmProvider === 'gemini') {
    if (!config.gemini.apiKey) missing.push('GEMINI_API_KEY');
  } else {
    if (!config.openai.apiKey) missing.push('OPENAI_API_KEY');
  }

  if (!config.linkedin.accessToken) missing.push('LINKEDIN_ACCESS_TOKEN');
  if (!config.linkedin.personUrn) missing.push('LINKEDIN_PERSON_URN');

  if (missing.length > 0) {
    console.warn(`[AVISO] Variáveis de ambiente faltando: ${missing.join(', ')}`);
    console.warn('O sistema pode apresentar falhas ao executar determinadas funções.');
  } else {
    console.log('[CONFIG] Variáveis de ambiente básicas carregadas e validadas.');
  }

  return missing.length === 0;
}

export default config;
