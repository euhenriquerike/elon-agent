import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_PATH = path.join(__dirname, '..', 'db.json');

const DEFAULT_DB = {
  sessions: {},
  history: []
};

class LocalDatabase {
  constructor() {
    this.data = { ...DEFAULT_DB };
    this.initialized = false;
  }

  async init() {
    if (this.initialized) return;
    try {
      await fs.access(DB_PATH);
      const rawData = await fs.readFile(DB_PATH, 'utf-8');
      this.data = JSON.parse(rawData);
    } catch (error) {
      // Se o arquivo não existir ou estiver corrompido, inicializa com o padrão
      await this.save();
    }
    this.initialized = true;
  }

  async save() {
    try {
      await fs.writeFile(DB_PATH, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (error) {
      console.error('Erro ao salvar o banco de dados JSON:', error);
    }
  }

  async getSession(chatId) {
    await this.init();
    const idStr = String(chatId);
    if (!this.data.sessions[idStr]) {
      this.data.sessions[idStr] = {
        chatId: chatId,
        state: 'idle', // idle, generating, draft_created, waiting_edit_x, waiting_edit_linkedin
        rawInput: '',
        draftX: '',
        draftLinkedIn: '',
        imagePath: '', // Caminho local do rascunho de imagem gerado
        imageUrl: '', // URL do DALL-E (expira em 1 hora)
        createdAt: null
      };
      await this.save();
    }
    return this.data.sessions[idStr];
  }

  async saveSession(chatId, sessionData) {
    await this.init();
    const idStr = String(chatId);
    this.data.sessions[idStr] = {
      ...this.data.sessions[idStr],
      ...sessionData
    };
    await this.save();
  }

  async clearSession(chatId) {
    await this.init();
    const idStr = String(chatId);
    if (this.data.sessions[idStr]) {
      this.data.sessions[idStr] = {
        chatId: chatId,
        state: 'idle',
        rawInput: '',
        draftX: '',
        draftLinkedIn: '',
        imagePath: '',
        imageUrl: '',
        createdAt: null
      };
      await this.save();
    }
  }

  async addToHistory(draft) {
    await this.init();
    this.data.history.push({
      id: Date.now().toString(36) + Math.random().toString(36).substring(2, 5),
      timestamp: new Date().toISOString(),
      ...draft
    });
    await this.save();
  }

  async getHistory() {
    await this.init();
    return this.data.history;
  }
}

export const db = new LocalDatabase();
export default db;
