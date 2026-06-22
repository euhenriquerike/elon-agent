import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '..', '.env') });

async function getLinkedinUrn() {
  const token = process.env.LINKEDIN_ACCESS_TOKEN;

  if (!token || token.includes('insira_seu_token')) {
    console.error('❌ Erro: Configure LINKEDIN_ACCESS_TOKEN no arquivo .env antes de rodar este script.');
    process.exit(1);
  }

  console.log('🔄 Consultando perfil do LinkedIn para obter a URN...');

  try {
    // Tenta primeiro usando o endpoint OpenID Connect (/v2/userinfo)
    const response = await axios.get('https://api.linkedin.com/v2/userinfo', {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    const sub = response.data.sub;
    if (sub) {
      console.log('\n✅ Perfil encontrado com sucesso via OpenID!');
      console.log(`Nome: ${response.data.name || ''} ${response.data.given_name || ''}`);
      console.log(`Sua URN do LinkedIn: urn:li:person:${sub}`);
      console.log('\nCopie o valor acima e cole na variável LINKEDIN_PERSON_URN no seu arquivo .env');
      return;
    }
  } catch (err) {
    console.log('⚠️ Falha ao obter dados via OpenID, tentando endpoint clássico /v2/me...');
  }

  try {
    // Tenta o endpoint clássico /v2/me (requer escopo r_liteprofile)
    const response = await axios.get('https://api.linkedin.com/v2/me', {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    const id = response.data.id;
    if (id) {
      console.log('\n✅ Perfil encontrado com sucesso via LiteProfile!');
      console.log(`Nome: ${response.data.localizedFirstName} ${response.data.localizedLastName}`);
      console.log(`Sua URN do LinkedIn: urn:li:person:${id}`);
      console.log('\nCopie o valor acima e cole na variável LINKEDIN_PERSON_URN no seu arquivo .env');
    }
  } catch (error) {
    console.error('\n❌ Erro ao buscar perfil. Verifique se o Token é válido ou se os escopos corretos foram selecionados.');
    if (error.response) {
      console.error('API Error Response:', error.response.data);
    } else {
      console.error(error.message);
    }
  }
}

getLinkedinUrn();
