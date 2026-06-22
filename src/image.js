import { OpenAI } from 'openai';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import axios from 'axios';
import { fileURLToPath } from 'url';
import config from './config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Pasta temporária para salvar imagens localmente
const TEMP_DIR = path.join(__dirname, '..', 'temp');

let openaiClient = null;
if (config.openai.apiKey) {
  openaiClient = new OpenAI({ apiKey: config.openai.apiKey });
}

/**
 * Garante que a pasta temporária existe
 */
async function ensureTempDir() {
  try {
    await fs.access(TEMP_DIR);
  } catch {
    await fs.mkdir(TEMP_DIR, { recursive: true });
  }
}

/**
 * Faz download da imagem a partir da URL e salva localmente
 * @param {string} url - URL temporária da imagem gerada pela OpenAI
 * @returns {Promise<string>} - Caminho absoluto da imagem salva localmente
 */
async function downloadImage(url) {
  await ensureTempDir();
  const filename = `ugc_${Date.now()}.png`;
  const outputPath = path.join(TEMP_DIR, filename);

  const writer = fsSync.createWriteStream(outputPath);
  const response = await axios({
    url,
    method: 'GET',
    responseType: 'stream'
  });

  response.data.pipe(writer);

  return new Promise((resolve, reject) => {
    writer.on('finish', () => resolve(outputPath));
    writer.on('error', reject);
  });
}

/**
 * Gera uma imagem realista no estilo UGC baseada no conteúdo do post
 * @param {string} postContent - Conteúdo ou ideia do post para basear a imagem
 * @returns {Promise<{imageUrl: string, localPath: string}>}
 */
export async function generateUgcImage(postContent) {
  if (!openaiClient) {
    throw new Error('Cliente OpenAI não configurado. Adicione a OPENAI_API_KEY.');
  }

  console.log('[IMAGE] Gerando imagem realista UGC no DALL-E 3...');

  // Prompt otimizado para estilo UGC realista, Succession aesthetic
  const basePrompt = `A raw, authentic UGC (User-Generated Content) photograph, captured on an iPhone 15 Pro. A successful tech entrepreneur in their 30s, natural expression, candid pose, no artificial staging. Succession TV show aesthetic: muted clean corporate colors, elegant and premium but understated. Soft natural daylight lighting. Depicting a workspace, cafe table, or modern office setting related to: ${postContent}. Very realistic skin textures, no airbrushing, no generic stock photo look.`;

  try {
    const response = await openaiClient.images.generate({
      model: 'dall-e-3',
      prompt: basePrompt,
      n: 1,
      size: '1024x1024',
      quality: 'standard',
      response_format: 'url'
    });

    const imageUrl = response.data[0].url;
    console.log('[IMAGE] Imagem gerada com sucesso pela OpenAI. Iniciando download local...');

    const localPath = await downloadImage(imageUrl);
    console.log(`[IMAGE] Imagem salva localmente em: ${localPath}`);

    return {
      imageUrl,
      localPath
    };
  } catch (error) {
    console.error('Erro na geração/download da imagem:', error);
    throw error;
  }
}

export default { generateUgcImage };
