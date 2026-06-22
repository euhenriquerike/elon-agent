import axios from 'axios';
import fs from 'fs/promises';
import config from './config.js';

/**
 * Helper para obter os cabeçalhos padrão da API do LinkedIn
 */
function getHeaders() {
  if (!config.linkedin.accessToken) {
    throw new Error('LinkedIn Access Token não configurado. Defina LINKEDIN_ACCESS_TOKEN no .env');
  }
  return {
    'Authorization': `Bearer ${config.linkedin.accessToken}`,
    'Content-Type': 'application/json',
    'X-Restli-Protocol-Version': '2.0.0'
  };
}

/**
 * Inicializa o upload de imagem no LinkedIn
 * @returns {Promise<{uploadUrl: string, imageUrn: string}>}
 */
async function initializeImageUpload() {
  const url = 'https://api.linkedin.com/v2/images?action=initializeUpload';
  const ownerUrn = config.linkedin.personUrn;

  if (!ownerUrn) {
    throw new Error('LinkedIn Person URN não configurado. Defina LINKEDIN_PERSON_URN no .env');
  }

  const payload = {
    initializeUploadRequest: {
      owner: ownerUrn
    }
  };

  console.log('[LINKEDIN] Inicializando upload de imagem...');
  const response = await axios.post(url, payload, { headers: getHeaders() });
  
  const { uploadUrl, image } = response.data.value;
  return { uploadUrl, imageUrn: image };
}

/**
 * Faz upload binário da imagem local para o LinkedIn usando a URL pré-assinada
 * @param {string} uploadUrl - URL obtida na inicialização
 * @param {string} imagePath - Caminho absoluto da imagem local
 */
async function uploadImageBinary(uploadUrl, imagePath) {
  console.log(`[LINKEDIN] Lendo arquivo de imagem de ${imagePath}...`);
  const fileData = await fs.readFile(imagePath);

  console.log('[LINKEDIN] Fazendo upload binário para o S3 do LinkedIn...');
  // O upload binário não precisa do cabeçalho X-Restli-Protocol-Version
  await axios.put(uploadUrl, fileData, {
    headers: {
      'Authorization': `Bearer ${config.linkedin.accessToken}`,
      'Content-Type': 'image/png'
    }
  });
  console.log('[LINKEDIN] Upload binário concluído.');
}

/**
 * Publica um post no LinkedIn (com ou sem imagem)
 * @param {string} text - O texto do post
 * @param {string} [imagePath] - Caminho local da imagem (opcional)
 * @returns {Promise<string>} - Retorna o ID ou URN do post criado
 */
export async function publishToLinkedIn(text, imagePath = '') {
  console.log('[LINKEDIN] Iniciando processo de publicação...');
  let imageUrn = null;

  try {
    // Se uma imagem local foi enviada, executa o fluxo de upload
    if (imagePath) {
      const uploadInfo = await initializeImageUpload();
      await uploadImageBinary(uploadInfo.uploadUrl, imagePath);
      imageUrn = uploadInfo.imageUrn;
      console.log(`[LINKEDIN] Imagem pronta. URN da Imagem: ${imageUrn}`);
    }

    const url = 'https://api.linkedin.com/v2/posts';
    
    // Payload básico de texto
    const payload = {
      author: config.linkedin.personUrn,
      commentary: text,
      visibility: 'PUBLIC',
      distribution: {
        feedDistribution: 'MAIN_FEED',
        targetEntities: [],
        thirdPartyDistributionChannels: []
      },
      lifecycleState: 'PUBLISHED'
    };

    // Adiciona a imagem se houver
    if (imageUrn) {
      payload.content = {
        media: {
          title: 'Imagem ELON UGC',
          id: imageUrn
        }
      };
    }

    console.log('[LINKEDIN] Enviando postagem final...');
    const response = await axios.post(url, payload, { headers: getHeaders() });
    
    // O cabeçalho 'x-restli-id' contém a URN do post criado
    const postId = response.headers['x-restli-id'] || 'sucesso';
    console.log(`[LINKEDIN] Post publicado com sucesso! ID: ${postId}`);
    return postId;

  } catch (error) {
    console.error('[LINKEDIN] Erro ao publicar no LinkedIn:');
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', JSON.stringify(error.response.data, null, 2));
      throw new Error(`LinkedIn API Error: ${error.response.status} - ${JSON.stringify(error.response.data)}`);
    } else {
      console.error('Erro de Rede/Configuração:', error.message);
      throw error;
    }
  }
}

export default { publishToLinkedIn };
