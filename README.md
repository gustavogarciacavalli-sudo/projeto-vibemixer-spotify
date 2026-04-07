# 🎧 VibeMixer — Seu som, seu mix.

![VibeMixer Banner](https://projeto-vibemixer-spotify.vercel.app/favicon.ico)

[![Versão](https://img.shields.io/badge/vers%C3%A3o-1.0.0-green.svg)](https://projeto-vibemixer-spotify.vercel.app/)
[![Next.js](https://img.shields.io/badge/Next.js-14-black.svg)](https://nextjs.org/)
[![Spotify API](https://img.shields.io/badge/Spotify-API-1DB954.svg)](https://developer.spotify.com/documentation/web-api)
[![Vercel](https://img.shields.io/badge/Vercel-Deploy-black.svg)](https://projeto-vibemixer-spotify.vercel.app/)

> O **VibeMixer** é um web app inteligente projetado para amantes da música que desejam curadoria real. Diferente de algoritmos genéricos, o VibeMixer combina a inteligência da Last.fm com o poder do Spotify para criar playlists baseadas no seu humor (Vibe) e nos seus artistas favoritos.

---

## ✨ Diferenciais Técnicos (O Coração do Projeto)

### 🚀 Motor Híbrido 100 (Hybrid Engine)
Para garantir estabilidade e precisão, desenvolvemos um motor de consulta que:
1. Analisa as **100 músicas mais populares** de cada artista via Last.fm.
2. Filtra localmente os resultados baseando-se na **Vibe** escolhida.
3. Realiza buscas **cirúrgicas** no Spotify para garantir capas de álbuns e links oficiais com **90% menos chamadas de rede**, eliminando erros de limite de taxa (429).

### 🎨 Vibe Cards
Não basta criar a playlist, você precisa compartilhar. O app gera **Vibe Cards** dinâmicos — cards estilizados com o nome da sua sessão prontos para serem compartilhados em redes sociais ou salvos como lembrança musical.

### 🔋 4 Modos de Mixagem (Vibe System)
- **🔥 HYPE**: Focado nos maiores sucessos e faixas mais recentes.
- **🌊 CHILL**: Mergulha no "Lado B" (posições 90-100) para descobrir raridades que você esqueceu.
- **🎛️ DJ SET**: Organiza as faixas em uma curva de energia, simulando uma transição profissional.
- **⚡ CAOS**: Uma mistura imprevisível entre o mainstream e o underground do artista.

---

## 🛠️ Stack Tecnológica

- **Frontend**: Next.js 14 (App Router) + TypeScript.
- **Estilização**: Raw CSS (Design System customizado com Glassmorphism).
- **Autenticação**: NextAuth.js (Spotify Provider).
- **APIs Externas**: 
  - **Spotify Web API**: Para busca, metadados de álbuns e exportação direta.
  - **Last.fm API**: Para inteligência de popularidade e pool de faixas.
- **Deploy**: Vercel.

---

## 📱 Mobile First & UX Premium

O VibeMixer foi construído com foco total na experiência mobile:
- **Responsive Layout**: Sidebar inteligente que se transforma em drawer.
- **Touch Friendly**: Grades de 2 colunas e botões de ação organizados para uso com uma mão.
- **Performance**: Feedback visual instantâneo em todas as buscas para uma sensação de app nativo.

---

## 🚀 Como Executar Localmente

1. Clone o repositório:
   ```bash
   git clone https://github.com/gustavogarciacavalli-sudo/projeto-vibemixer-spotify.git
   ```
2. Instale as dependências:
   ```bash
   npm install
   ```
3. Configure o `.env.local` com suas credenciais:
   ```env
   SPOTIFY_CLIENT_ID=seu_id
   SPOTIFY_CLIENT_SECRET=seu_secret
   NEXTAUTH_SECRET=sua_chave
   NEXTAUTH_URL=http://localhost:3000
   ```
4. Rode o ambiente de desenvolvimento:
   ```bash
   npm run dev
   ```

---

## 📄 Licença

Este projeto está sob a licença [MIT](LICENSE).

---

Criado com 🎧 e ⚡ por **Gustavo Garcia Cavalli**.
