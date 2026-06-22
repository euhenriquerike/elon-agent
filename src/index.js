import express from 'express';
import config, { validateConfig } from './config.js';
import db from './db.js';
import { initTelegramBot } from './telegram.js';

async function main() {
  console.log('==================================================');
  console.log('            INICIANDO AGENTE ELON                 ');
  console.log('==================================================');

  // 1. Valida variáveis de ambiente
  validateConfig();

  // 2. Inicializa o Banco de Dados Local
  console.log('[DB] Inicializando banco de dados local...');
  await db.init();
  console.log('[DB] Banco de dados inicializado com sucesso.');

  // 3. Inicializa o Bot do Telegram
  console.log('[TELEGRAM] Inicializando bot...');
  initTelegramBot();

  // 4. Cria o servidor Express para satisfazer o Railway (healthcheck port)
  const app = express();
  app.use(express.json());

  app.get('/', (req, res) => {
    res.json({
      status: 'online',
      name: 'ELON Agent',
      version: '1.0.0',
      description: 'Agente de Conteúdo Autônomo 24/7'
    });
  });

  app.get('/health', (req, res) => {
    res.status(200).send('OK');
  });

  app.listen(config.port, '0.0.0.0', () => {
    console.log(`[HTTP] Servidor rodando na porta ${config.port} (0.0.0.0) para healthcheck.`);
  });
}

main().catch((error) => {
  console.error('[ERRO CRÍTICO] Falha ao iniciar o sistema:', error);
  process.exit(1);
});
