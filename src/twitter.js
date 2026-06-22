import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import config from './config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SCRIPT_PATH = path.join(__dirname, '..', 'scripts', 'publish_twitter.py');

/**
 * Publica um post no Twitter/X chamando o script Python auxiliar
 * @param {string} text - O conteúdo de texto do tweet
 * @param {string} [imagePath] - O caminho local da imagem a ser anexada (opcional)
 * @returns {Promise<string>} - Retorna mensagem de sucesso ou erro
 */
export function publishToTwitter(text, imagePath = '') {
  return new Promise((resolve, reject) => {
    console.log('[TWITTER] Spawning processo Python para postagem no X...');

    // Verifica se existe o ambiente virtual local, caso contrário usa o python3 global
    const localVenv = path.join(__dirname, '..', '.venv', 'bin', 'python3');
    const pythonExecutable = fs.existsSync(localVenv) ? localVenv : 'python3';

    const args = [SCRIPT_PATH, '--text', text];
    if (imagePath) {
      args.push('--image', imagePath);
    }

    // Passa as variáveis de ambiente atuais para o processo filho
    const child = spawn(pythonExecutable, args, {
      env: {
        ...process.env,
        PYTHONUNBUFFERED: '1'
      }
    });

    let stdoutData = '';
    let stderrData = '';

    child.stdout.on('data', (data) => {
      const output = data.toString();
      stdoutData += output;
      console.log(`[TWITTER-PYTHON-OUT]: ${output.trim()}`);
    });

    child.stderr.on('data', (data) => {
      const errorOutput = data.toString();
      stderrData += errorOutput;
      console.error(`[TWITTER-PYTHON-ERR]: ${errorOutput.trim()}`);
    });

    child.on('close', (code) => {
      if (code === 0) {
        console.log('[TWITTER] Processo do Twitter finalizado com sucesso.');
        resolve(stdoutData || 'Tweet publicado com sucesso!');
      } else {
        console.error(`[TWITTER] Processo do Twitter falhou com código de saída ${code}.`);
        reject(new Error(stderrData || `Script Python falhou com código ${code}`));
      }
    });

    child.on('error', (err) => {
      console.error('[TWITTER] Falha ao iniciar processo Python:', err);
      reject(err);
    });
  });
}

export default { publishToTwitter };
