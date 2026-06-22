# ==============================================================================
# Dockerfile para o ELON - Node.js
# ==============================================================================
FROM node:20-bookworm-slim

WORKDIR /app

# Copia e instala as dependências do Node.js
COPY package*.json ./
RUN npm ci --only=production

# Copia todo o código-fonte da aplicação
COPY . .

# Expõe a porta utilizada pelo healthcheck do Railway
EXPOSE 8080

# Comando para rodar a aplicação
CMD ["npm", "start"]
