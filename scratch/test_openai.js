import { generateDrafts } from '../src/llm.js';
import { generateUgcImage } from '../src/image.js';
import { validateConfig } from '../src/config.js';

async function testOpenAI() {
  console.log('--- TESTANDO INTEGRAÇÃO DE IA (LLM E DALL-E) ---');
  validateConfig();

  const testIdea = "hoje eu fechei uma rodada de investimento pré-seed para a minha nova startup de ia. o futuro pertence a quem executa rápido.";

  try {
    console.log('\n1. Testando geração de posts com LLM...');
    const drafts = await generateDrafts(testIdea);
    console.log('✅ Rascunhos gerados com sucesso!');
    console.log('Rascunho X:\n', drafts.draftX);
    console.log('\nRascunho LinkedIn:\n', drafts.draftLinkedIn);

    console.log('\n2. Testando geração de imagem UGC com DALL-E 3...');
    const imageResult = await generateUgcImage(drafts.draftLinkedIn);
    console.log('✅ Imagem gerada com sucesso!');
    console.log('URL Temporária:', imageResult.imageUrl);
    console.log('Salva Localmente em:', imageResult.localPath);

    console.log('\n🎉 TESTE DE IA CONCLUÍDO COM SUCESSO!');
  } catch (error) {
    console.error('\n❌ Erro durante o teste de IA:', error);
  }
}

testOpenAI();
