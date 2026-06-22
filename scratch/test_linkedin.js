import { publishToLinkedIn } from '../src/linkedin.js';
import { validateConfig } from '../src/config.js';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function testLinkedIn() {
  console.log('--- TESTANDO PUBLICAÇÃO NO LINKEDIN ---');
  validateConfig();

  const testText = "este é um post de teste automatizado enviado pelo elon, meu agente autônomo.\n\no sistema está oficialmente operacional.";
  
  // Cria uma imagem de teste temporária rápida caso não tenha nenhuma imagem real para testar
  const dummyImagePath = path.join(__dirname, 'dummy_test.png');
  
  try {
    // Escreve um arquivo vazio ou pequeno para simular uma imagem caso ela não exista
    // Nota: É recomendável usar uma imagem PNG real de teste se quiser validar o renderizador do LinkedIn.
    await fs.writeFile(dummyImagePath, 'dummy png content to simulate upload');

    console.log('\nTentando publicar no LinkedIn...');
    
    // Altere para true para testar apenas texto, ou false para testar com imagem fictícia
    // Se for testar imagem binária real, aponte para um PNG válido ou use o test_openai.js para gerar uma
    const testOnlyText = true;

    let postId;
    if (testOnlyText) {
      console.log('Postando apenas texto...');
      postId = await publishToLinkedIn(testText);
    } else {
      console.log(`Postando com imagem fictícia: ${dummyImagePath}...`);
      postId = await publishToLinkedIn(testText, dummyImagePath);
    }

    console.log(`\n✅ Publicado com sucesso! ID do Post no LinkedIn: ${postId}`);
    console.log('Verifique a página do seu perfil/empresa no LinkedIn.');

  } catch (error) {
    console.error('\n❌ Erro durante o teste do LinkedIn:', error);
  } finally {
    // Remove o arquivo temporário fictício
    await fs.unlink(dummyImagePath).catch(() => {});
  }
}

testLinkedIn();
