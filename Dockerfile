# ==============================================================================
# Dockerfile para o ELON - Node.js + Python 3
# ==============================================================================
FROM node:20-bookworm-slim

# Instala Python 3, pip, venv e dependências de build necessárias para o Tweepy
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-venv \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Cria e ativa o ambiente virtual do Python para evitar conflitos de pacotes do sistema
RUN python3 -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

WORKDIR /app

# Copia e instala as dependências do Node.js
COPY package*.json ./
RUN npm ci --only=production

# Copia e instala as dependências do Python
COPY requirements.txt ./
RUN pip3 install --no-cache-dir -r requirements.txt

# Copia todo o código-fonte da aplicação
COPY . .

# Garante que o script Python tenha permissão de execução
RUN chmod +x scripts/publish_twitter.py

# Expõe a porta utilizada pelo healthcheck do Railway
EXPOSE 8080

# Comando para rodar a aplicação
CMD ["npm", "start"]
