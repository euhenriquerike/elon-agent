import { publishToTwitter } from '../src/twitter.js';
import { validateConfig } from '../src/config.js';

async function testTwitter() {
  console.log('--- TESTANDO PUBLICAÇÃO NO X (TWITTER) ---');
  validateConfig();

  const testText = "este é um tweet de teste automatizado enviado pelo elon agent.";

  try {
    console.log('\nTentando publicar no Twitter/X...');
    const result = await publishToTwitter(testText);
    console.log('\n✅ Publicado com sucesso!');
    console.log('Resultado:', result);
    console.log('Verifique seu feed no Twitter/X.');
  } catch (error) {
    console.error('\n❌ Erro durante o teste do Twitter:', error);
  }
}

testTwitter();
