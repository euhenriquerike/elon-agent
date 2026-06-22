import { OpenAI } from 'openai';
import { GoogleGenerativeAI } from '@google/generative-ai';
import config from './config.js';

let openaiClient = null;
if (config.openai.apiKey) {
  openaiClient = new OpenAI({ apiKey: config.openai.apiKey });
}

let geminiClient = null;
if (config.gemini.apiKey) {
  geminiClient = new GoogleGenerativeAI(config.gemini.apiKey);
}

const SYSTEM_PROMPT = `
Você é o ELON, um redator de elite especializado em conteúdo viral de negócios, tecnologia e startups no LinkedIn.
Seu objetivo é transformar as ideias brutas do usuário em rascunhos de alta conversão e impacto.

Regras Estritas de Estilo e Escrita:
1. Absolutamente TODAS as palavras devem ser em letras minúsculas (all-lowercase), sem exceções. Exemplo: "hoje eu aprendi que..." em vez de "Hoje eu aprendi que...".
2. Sem hashtags. Nunca use hashtags (#marketing, #startups, etc).
3. Emojis extremamente limitados: use no máximo 1 emoji discreto por post, ou nenhum.
4. Estrutura limpa: divida o texto em no máximo 4 a 5 blocos muito curtos, scannables (espaçados por uma linha em branco). Cada bloco deve ter de 1 a 2 frases simples.
5. Sem clichês de coach ou jargões corporativos vazios. Proibido usar termos como:
   - "mindset"
   - "alta performance"
   - "esteja preparado"
   - "o futuro é agora"
   - "disrupção" / "disruptivo"
   - "sair da zona de conforto"
   - "revolucionário"
   - "sinergia"
6. Tom de voz: direto, cínico mas inteligente, observador prático. Uma estética de "Succession" ou de fundador de tech ocupado escrevendo direto do celular com luz natural, sem poses artificiais.

Você deve gerar um rascunho de post otimizado para o LinkedIn a partir da ideia bruta enviada, respeitando todas as regras acima.

Retorne obrigatoriamente um objeto JSON estruturado com o seguinte formato:
{
  "draftLinkedIn": "rascunho do linkedin em letras minúsculas"
}
`;

/**
 * Gera rascunhos de posts usando OpenAI GPT-4o
 */
async function generateWithOpenAI(rawInput) {
  if (!openaiClient) {
    throw new Error('Cliente OpenAI não configurado. Adicione a OPENAI_API_KEY.');
  }

  const response = await openaiClient.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: `Ideia bruta do usuário:\n"${rawInput}"` }
    ],
    response_format: { type: 'json_object' }
  });

  const content = response.choices[0].message.content;
  return JSON.parse(content);
}

/**
 * Gera rascunhos de posts usando Gemini 2.0 Flash com Search Grounding (se disponível)
 */
async function generateWithGemini(rawInput) {
  if (!config.gemini.apiKey) {
    throw new Error('Chave do Gemini não configurada. Adicione a GEMINI_API_KEY.');
  }

  const genAI = new GoogleGenerativeAI(config.gemini.apiKey);
  const model = genAI.getGenerativeModel({
    model: 'gemini-flash-latest',
    systemInstruction: SYSTEM_PROMPT,
    generationConfig: {
      responseMimeType: 'application/json'
    }
  });

  let lastError = null;
  const maxRetries = 3;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`[LLM] Chamando Gemini (tentativa ${attempt}/${maxRetries})...`);
      const result = await model.generateContent({
        contents: [
          {
            role: 'user',
            parts: [{ text: `Ideia bruta do usuário:\n"${rawInput}"` }]
          }
        ]
      });

      const responseText = result.response.text();
      return JSON.parse(responseText);
    } catch (error) {
      console.warn(`[LLM] Tentativa ${attempt} falhou com erro: ${error.message}`);
      lastError = error;
      
      // Se for um erro de 503, espera e tenta novamente
      if (attempt < maxRetries) {
        const delay = attempt * 1500; // 1.5s, 3s
        console.log(`[LLM] Aguardando ${delay}ms antes da próxima tentativa...`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError;
}

/**
 * Função principal para geração de rascunhos
 * @param {string} rawInput - A ideia bruta enviada pelo Telegram
 * @returns {Promise<{draftLinkedIn: string}>}
 */
export async function generateDrafts(rawInput) {
  const provider = config.llmProvider.toLowerCase();
  console.log(`[LLM] Gerando rascunho do LinkedIn usando o provedor: ${provider}`);

  try {
    if (provider === 'gemini') {
      return await generateWithGemini(rawInput);
    } else {
      return await generateWithOpenAI(rawInput);
    }
  } catch (error) {
    console.error(`Erro ao gerar posts com ${provider}:`, error);
    if (provider === 'gemini' && openaiClient) {
      console.log('[LLM] Tentando fallback para OpenAI...');
      return await generateWithOpenAI(rawInput);
    }
    throw error;
  }
}

export default { generateDrafts };
