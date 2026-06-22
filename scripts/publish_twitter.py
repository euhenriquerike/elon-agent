#!/usr/bin/env python3
import os
import sys
import argparse
import tweepy
from dotenv import load_dotenv

# Carrega arquivo .env se rodando diretamente fora do spawn Node (ex: para testes locais)
load_dotenv()

def get_args():
    parser = argparse.ArgumentParser(description="Publicar tweet com texto e imagem opcional usando Tweepy API v2.")
    parser.add_argument("--text", required=True, help="Texto do Tweet")
    parser.add_argument("--image", required=False, help="Caminho absoluto para a imagem local")
    return parser.parse_args()

def main():
    args = get_args()
    
    # Credenciais obtidas do ambiente
    consumer_key = os.environ.get("TWITTER_CONSUMER_KEY")
    consumer_secret = os.environ.get("TWITTER_CONSUMER_SECRET")
    access_token = os.environ.get("TWITTER_ACCESS_TOKEN")
    access_token_secret = os.environ.get("TWITTER_ACCESS_TOKEN_SECRET")

    # Validação de credenciais
    missing = []
    if not consumer_key: missing.append("TWITTER_CONSUMER_KEY")
    if not consumer_secret: missing.append("TWITTER_CONSUMER_SECRET")
    if not access_token: missing.append("TWITTER_ACCESS_TOKEN")
    if not access_token_secret: missing.append("TWITTER_ACCESS_TOKEN_SECRET")

    if missing:
        print(f"ERRO: Credenciais do Twitter faltando no ambiente: {', '.join(missing)}", file=sys.stderr)
        sys.exit(1)

    try:
        print("[PYTHON] Iniciando autenticação no Twitter...", flush=True)
        
        # Cliente v2 para criar Tweets
        client = tweepy.Client(
            consumer_key=consumer_key,
            consumer_secret=consumer_secret,
            access_token=access_token,
            access_token_secret=access_token_secret
        )

        media_ids = []

        # O upload de mídia ainda requer a API v1.1 no Twitter
        if args.image:
            if not os.path.exists(args.image):
                print(f"ERRO: Arquivo de imagem não encontrado em: {args.image}", file=sys.stderr)
                sys.exit(1)

            print(f"[PYTHON] Fazendo upload da imagem v1.1: {args.image}...", flush=True)
            auth = tweepy.OAuth1UserHandler(
                consumer_key, consumer_secret, access_token, access_token_secret
            )
            api_v1 = tweepy.API(auth)
            
            # Realiza o upload da imagem
            media = api_v1.media_upload(filename=args.image)
            media_ids.append(media.media_id)
            print(f"[PYTHON] Imagem enviada com sucesso! Media ID: {media.media_id}", flush=True)

        print("[PYTHON] Criando o Tweet (API v2)...", flush=True)
        
        if media_ids:
            response = client.create_tweet(text=args.text, media_ids=media_ids)
        else:
            response = client.create_tweet(text=args.text)

        tweet_id = response.data['id']
        print(f"[PYTHON] Tweet publicado com sucesso! ID: {tweet_id}", flush=True)
        sys.exit(0)

    except Exception as e:
        print(f"ERRO ao publicar no Twitter/X: {str(e)}", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
