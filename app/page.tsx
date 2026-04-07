"use client";
import { signIn, signOut, useSession } from "next-auth/react";
import { useState, useEffect, useRef, useCallback } from "react";

const LASTFM_KEY = "8d18e4b8677d56bb7eb2d05f293cee75";
const SPOTIFY_API = "https://api.spotify.com/v1";

type Artist = { id: string; name: string; image: string };
type Track = {
  name: string; artist: string; image: string; listeners: number;
  spotifyUri?: string; previewUrl?: string; externalUrl?: string; albumName?: string; albumType?: string;
};
type SavedPlaylist = {
  id: string; name: string; tracks: Track[];
  artists: string[]; date: string; vibe: string; coverImage?: string;
};

const VIBES = [
  { id: "dj",    label: "DJ SET",  icon: "🎛️", desc: "Curva de energia" },
  { id: "hype",  label: "HYPE",    icon: "🔥", desc: "Mais tocadas"     },
  { id: "chill", label: "CHILL",   icon: "🌊", desc: "Menos tocadas"    },
  { id: "caos",  label: "CAOS",    icon: "⚡", desc: "Aleatório"        },
];

const G = "#22c55e";
const VIBE_COLORS: Record<string,(a:number)=>string> = {
  dj:    (a) => `rgba(34,197,94,${a})`,
  hype:  (a) => `rgba(249,115,22,${a})`,
  chill: (a) => `rgba(6,182,212,${a})`,
  caos:  (a) => `rgba(168,85,247,${a})`,
};
const VIBE_HEX: Record<string,string> = {
  dj:    "#22c55e",
  hype:  "#f97316",
  chill: "#06b6d4",
  caos:  "#a855f7",
};

export default function Home() {
  const { data: session, status } = useSession();

  const [topArtists,      setTopArtists]      = useState<Artist[]>([]);
  const [selectedArtists, setSelectedArtists] = useState<Artist[]>([]);
  const [searchQuery,     setSearchQuery]     = useState("");
  const [searchResults,   setSearchResults]   = useState<Artist[]>([]);
  const [searching,       setSearching]       = useState(false);

  const [trackSearchQuery,   setTrackSearchQuery]   = useState("");
  const [trackSearchResults, setTrackSearchResults] = useState<Track[]>([]);
  const [trackSearching,     setTrackSearching]     = useState(false);

  const [tracksPerArtist, setTracksPerArtist] = useState(5);
  const [selectedVibe,    setSelectedVibe]    = useState("dj");
  const [isDragging,      setIsDragging]      = useState(false);

  const [playlist,   setPlaylist]   = useState<Track[]>([]);
  const [generating, setGenerating] = useState(false);
  const [progress,   setProgress]   = useState(0);
  const [step,       setStep]       = useState<"artists"|"playlist">("artists");

  const [savedPlaylists, setSavedPlaylists] = useState<SavedPlaylist[]>([]);
  const [libraryLoaded,  setLibraryLoaded]  = useState(false);
  const [playlistName,   setPlaylistName]   = useState("");
  const [activeSavedId,  setActiveSavedId]  = useState<string|null>(null);
  const [editingTitle,   setEditingTitle]   = useState(false);
  const [exporting,      setExporting]      = useState(false);
  const [genStory,       setGenStory]       = useState(false);
  const [cardPreviewUrl, setCardPreviewUrl] = useState<string|null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shuffling,      setShuffling]      = useState(false);
  const [sidebarTab,     setSidebarTab]     = useState<"config"|"library">("config");

  const [playingId, setPlayingId] = useState<string|null>(null);
  const [activeAlbum, setActiveAlbum] = useState<string|null>(null);
  const [draggedIdx, setDraggedIdx] = useState<number|null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number|null>(null);
  const audioRef    = useRef<HTMLAudioElement|null>(null);
  const carouselRef = useRef<HTMLDivElement|null>(null);

  const [isDraggingCarousel, setIsDraggingCarousel] = useState(false);
  const dragStartX     = useRef(0);
  const dragScrollLeft = useRef(0);
  const searchTimer    = useRef<NodeJS.Timeout|null>(null);
  const trackTimer     = useRef<NodeJS.Timeout|null>(null);

  const [toast, setToast] = useState({ show: false, msg: "", ok: true });
  const showToast = useCallback((msg: string, ok = true) => {
    setToast({ show: true, msg, ok });
    setTimeout(() => setToast(t => ({ ...t, show: false })), 3000);
  }, []);

  const delay = (ms: number) => new Promise(r => setTimeout(r, ms));

  // Library
  useEffect(() => {
    try { const r = localStorage.getItem("vm4"); if (r) setSavedPlaylists(JSON.parse(r)); } catch {}
    setLibraryLoaded(true);
  }, []);
  useEffect(() => {
    if (libraryLoaded) localStorage.setItem("vm4", JSON.stringify(savedPlaylists));
  }, [savedPlaylists, libraryLoaded]);

  // Top artists
  useEffect(() => {
    const token = (session as any)?.accessToken;
    if (!token) return;
    fetch(`${SPOTIFY_API}/me/top/artists?limit=50&time_range=medium_term`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.json() : null).then(d => {
        if (!d) return;
        const arts: Artist[] = d.items.map((a: any) => ({ id: a.id, name: a.name, image: a.images?.[0]?.url ?? "" }));
        setTopArtists(arts);
        if (selectedArtists.length === 0) setSelectedArtists(arts.slice(0, 4));
      }).catch(console.error);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  // Search
  const handleSearch = useCallback(async (q: string) => {
    setSearchQuery(q);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (q.length < 2) { setSearchResults([]); setSearching(false); return; }
    
    setSearching(true); // Feedback imediato
    searchTimer.current = setTimeout(async () => {
      const token = (session as any)?.accessToken;
      if (!token) return;
      try {
        const r = await fetch(`${SPOTIFY_API}/search?q=${encodeURIComponent(q)}&type=artist&limit=6`, { headers: { Authorization: `Bearer ${token}` } });
        const d = await r.json();
        setSearchResults((d.artists?.items ?? []).map((a: any) => ({ id: a.id, name: a.name, image: a.images?.[0]?.url ?? "" })));
      } catch { setSearchResults([]); } finally { setSearching(false); }
    }, 550);
  }, [session]);

  const handleTrackSearch = useCallback(async (q: string) => {
    setTrackSearchQuery(q);
    if (trackTimer.current) clearTimeout(trackTimer.current);
    if (q.length < 2) { setTrackSearchResults([]); setTrackSearching(false); return; }

    setTrackSearching(true); // Feedback imediato
    trackTimer.current = setTimeout(async () => {
      const token = (session as any)?.accessToken;
      if (!token) return;
      try {
        const r = await fetch(`${SPOTIFY_API}/search?q=${encodeURIComponent(q)}&type=track&limit=5`, { headers: { Authorization: `Bearer ${token}` } });
        const d = await r.json();
        setTrackSearchResults((d.tracks?.items ?? []).map((st: any) => ({
          name: st.name,
          artist: st.artists[0]?.name ?? "Unknown",
          image: st.album?.images?.[0]?.url ?? "",
          listeners: 0,
          spotifyUri: st.uri,
          previewUrl: st.preview_url ?? undefined,
          externalUrl: st.external_urls?.spotify,
          albumName: st.album?.name,
          albumType: st.album?.album_type,
        })));
      } catch { setTrackSearchResults([]); } finally { setTrackSearching(false); }
    }, 550);
  }, [session]);

  const toggleArtist = useCallback((a: Artist) => {
    setSelectedArtists(prev => prev.find(x => x.id === a.id) ? prev.filter(x => x.id !== a.id) : [...prev, a]);
  }, []);

  // Carousel drag
  const onCDown = (e: React.MouseEvent) => {
    if (!carouselRef.current) return;
    setIsDraggingCarousel(true);
    dragStartX.current = e.pageX - carouselRef.current.offsetLeft;
    dragScrollLeft.current = carouselRef.current.scrollLeft;
  };
  const onCMove = (e: React.MouseEvent) => {
    if (!isDraggingCarousel || !carouselRef.current) return;
    e.preventDefault();
    const x = e.pageX - carouselRef.current.offsetLeft;
    carouselRef.current.scrollLeft = dragScrollLeft.current - (x - dragStartX.current) * 1.5;
  };
  const onCUp = () => setIsDraggingCarousel(false);

  // Generate
  const generatePlaylist = async () => {
    if (!selectedArtists.length) return;
    const token = (session as any)?.accessToken;
    setGenerating(true); setProgress(0); setPlaylist([]);
    try {
      let all: Track[] = [];
      const totalSteps = selectedArtists.length * (1 + tracksPerArtist);
      let doneSteps = 0;

      for (const artist of selectedArtists) {
        // 1. Inteligência Last.fm (Pool de 100)
        const lfR = await fetch(`https://ws.audioscrobbler.com/2.0/?method=artist.gettoptracks&artist=${encodeURIComponent(artist.name)}&api_key=${LASTFM_KEY}&format=json&limit=100`);
        const lfD = await lfR.json();
        let pool = lfD.toptracks?.track ?? [];
        if (!Array.isArray(pool)) pool = [pool];
        doneSteps++;
        setProgress(Math.round((doneSteps / totalSteps) * 100));

        // 2. Filtro Local de Vibe (dentro das 100)
        let selectedFromPool: any[] = [];
        if (selectedVibe === "hype") {
          selectedFromPool = pool.slice(0, tracksPerArtist);
        } else if (selectedVibe === "chill") {
          const start = Math.max(0, pool.length - tracksPerArtist);
          selectedFromPool = pool.slice(start, start + tracksPerArtist);
        } else if (selectedVibe === "caos") {
          selectedFromPool = [...pool].sort(() => Math.random() - 0.5).slice(0, tracksPerArtist);
        } else {
          // DJ SET / Spread
          const step = Math.max(1, Math.floor(pool.length / tracksPerArtist));
          selectedFromPool = Array.from({length: tracksPerArtist}, (_, i) => pool[Math.min(i * step, pool.length - 1)]).filter(Boolean);
        }
        
        // 3. Resolução Cirúrgica no Spotify (Apenas para as escolhidas)
        for (const t of selectedFromPool) {
          await delay(180); // Frequência segura
          const clean = t.name.replace(/\s*[-–(].*/, "").trim();
          const q = encodeURIComponent(`track:${clean} artist:${artist.name}`);
          let sR = await fetch(`${SPOTIFY_API}/search?q=${q}&type=track&limit=1`, { headers: { Authorization: `Bearer ${token}` } });
          
          if (sR.status === 429) { 
            await delay(3500); 
            sR = await fetch(`${SPOTIFY_API}/search?q=${q}&type=track&limit=1`, { headers: { Authorization: `Bearer ${token}` } }); 
          }

          const track: Track = { 
            name: t.name, 
            artist: artist.name, 
            listeners: Number(t.listeners), 
            image: artist.image 
          };

          if (sR.ok) {
            const sd = await sR.json();
            const st = sd.tracks?.items?.[0];
            if (st) {
              track.image = st.album?.images?.[0]?.url ?? artist.image;
              track.albumName = st.album?.name;
              track.albumType = st.album?.album_type;
              track.spotifyUri = st.uri;
              track.previewUrl = st.preview_url ?? undefined;
              track.externalUrl = st.external_urls?.spotify;
            }
          }
          all.push(track);
          doneSteps++;
          setProgress(Math.round((doneSteps / totalSteps) * 100));
        }
      }

      // Ordenação final por Vibe
      if      (selectedVibe === "dj")    { all.sort((a,b)=>a.listeners-b.listeners); const c:Track[]=[]; all.forEach((t,i)=>i%2===0?c.push(t):c.unshift(t)); all=c; }
      else if (selectedVibe === "hype")  all.sort((a,b)=>b.listeners-a.listeners);
      else if (selectedVibe === "chill") all.sort((a,b)=>a.listeners-b.listeners);
      else                               all.sort(()=>Math.random()-0.5);

      setPlaylist(all); setPlaylistName(""); setActiveSavedId(null); setStep("playlist");
      showToast("Mix híbrido gerado 🎧");
    } catch (e) { 
      console.error(e); 
      showToast("Erro na sincronização. Tente relogar.", false); 
    } finally { 
      setGenerating(false); setProgress(0); 
    }
  };

  // Shuffle
  const shufflePlaylist = () => {
    setShuffling(true);
    setTimeout(() => { setPlaylist(p => [...p].sort(() => Math.random() - 0.5)); setShuffling(false); showToast("Embaralhado 🔀"); }, 400);
  };

  // Export Spotify — lógica que funciona em Development Mode
  const exportToSpotify = async () => {
    const token = (session as any)?.accessToken;
    if (!token || !playlist.length) {
      showToast("Token ausente. Deslogue e logue novamente.", false);
      return;
    }
    const uris = playlist.map(t => t.spotifyUri).filter(Boolean);
    if (!uris.length) return showToast("Sem URIs do Spotify encontradas.", false);

    setExporting(true);
    try {
      // Cria a playlist na conta do usuário autenticado
      const plR = await fetch("https://api.spotify.com/v1/me/playlists", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          name: playlistName || "Sessão VibeMixer",
          description: "Gerada no VibeMixer ⚡",
          public: false,
        }),
      });

      if (!plR.ok) {
        const errData = await plR.json();
        console.error("[VibeMixer] 403 body:", JSON.stringify(errData));
        console.warn("[VibeMixer] Scopes granted by Spotify:", (session as any)?.scope);
        throw new Error(errData.error?.message || "Erro de permissão na criação.");
      }

      const pl = await plR.json();

      // Adiciona as faixas utilizando a rota oficial e mais atualizada (/items)
      for (let i = 0; i < uris.length; i += 100) {
        const addR = await fetch(`https://api.spotify.com/v1/playlists/${pl.id}/items`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ uris: uris.slice(i, i + 100) }),
        });
        if (!addR.ok) {
          const errData = await addR.json();
          throw new Error("Tracks err: " + (errData.error?.message || addR.statusText));
        }
      }

      // Tenta subir capa gerada do canvas
      try {
        const coverB64 = await generateCoverB64(playlistName || "Vibe");
        if (coverB64) {
          await fetch(`https://api.spotify.com/v1/playlists/${pl.id}/images`, {
            method: "PUT",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "image/jpeg" },
            body: coverB64,
          });
        }
      } catch (coverErr) {
        console.warn("Playlist criada, erro ao subir capa:", coverErr);
      }

      showToast("Exportado para o Spotify ✅");
    } catch (e: any) {
      console.error(e);
      showToast(e.message || "Falha ao exportar.", false);
    } finally {
      setExporting(false);
    }
  };

  // Gera capa JPEG em base64 para o Spotify (máx 256KB)
  const generateCoverB64 = async (name: string): Promise<string | null> => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 640; canvas.height = 640;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#050a05"; ctx.fillRect(0, 0, 640, 640);
      const grd = ctx.createRadialGradient(320, 320, 0, 320, 320, 400);
      grd.addColorStop(0, "rgba(34,197,94,0.25)"); grd.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grd; ctx.fillRect(0, 0, 640, 640);

      const covers = Array.from(new Set(playlist.map(t => t.image).filter(Boolean))).slice(0, 4);
      if (covers.length >= 4) {
        const loadImg = (src: string): Promise<HTMLImageElement> =>
          new Promise(res => { const img = new Image(); img.crossOrigin = "anonymous"; img.onload = () => res(img); img.onerror = () => res(img); img.src = src; });
        const imgs = await Promise.all(covers.map(loadImg));
        const positions: [number,number][] = [[0,0],[320,0],[0,320],[320,320]];
        imgs.forEach((img, i) => {
          if (img.complete && img.naturalWidth > 0) {
            ctx.save(); ctx.globalAlpha = 0.6;
            ctx.drawImage(img, positions[i][0], positions[i][1], 320, 320);
            ctx.restore();
          }
        });
      }

      ctx.fillStyle = "rgba(5,10,5,0.55)"; ctx.fillRect(0, 0, 640, 640);
      ctx.fillStyle = "#22c55e"; ctx.font = "bold 38px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("VIBEMIXER", 320, 280);
      ctx.fillStyle = "#fff"; ctx.font = `bold ${name.length > 14 ? 36 : 52}px sans-serif`;
      ctx.fillText(name.substring(0, 18).toUpperCase(), 320, 370);

      return canvas.toDataURL("image/jpeg", 0.8).split(",")[1];
    } catch { return null; }
  };

  // Save
  const savePlaylist = () => {
    if (!playlist.length) return showToast("Playlist vazia!", false);
    const name = playlistName.trim() || "Sessão VibeMixer";
    const id = activeSavedId ?? Date.now().toString();
    const entry: SavedPlaylist = { id, name, tracks: playlist, artists: selectedArtists.map(a => a.name), date: new Date().toLocaleDateString("pt-BR"), vibe: selectedVibe, coverImage: playlist[0]?.image };
    setSavedPlaylists(prev => activeSavedId ? prev.map(p => p.id === id ? entry : p) : [entry, ...prev]);
    setActiveSavedId(id);
    if (!playlistName.trim()) setPlaylistName(name);
    showToast("Salvo ✓");
  };

  const deleteFromLibrary = (id: string) => {
    setSavedPlaylists(prev => prev.filter(p => p.id !== id));
    if (activeSavedId === id) { setActiveSavedId(null); setStep("artists"); }
    showToast("Removido");
  };

  // Audio
  const playPreview = (id: string, url?: string) => {
    if (!url || !audioRef.current) return;
    if (playingId === id) { audioRef.current.pause(); setPlayingId(null); return; }
    audioRef.current.src = url; audioRef.current.volume = 0.25;
    audioRef.current.play().catch(() => {}); setPlayingId(id);
  };
  const stopPreview = () => { audioRef.current?.pause(); setPlayingId(null); };
  const removeTrack = (idx: number) => { setPlaylist(prev => prev.filter((_, i) => i !== idx)); showToast("Faixa removida"); };

  // Story card
  const generateStory = async () => {
    if (!playlist.length) return;
    setGenStory(true); showToast("Gerando Vibe Card...");
    try {
      const vHex = VIBE_HEX[selectedVibe] ?? G;
      const vibe = VIBES.find(v => v.id === selectedVibe);

      const canvas = document.createElement("canvas");
      canvas.width = 1080; canvas.height = 1920;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#050a05"; ctx.fillRect(0, 0, 1080, 1920);

      // Background blur from first artist
      const uniqueArtists = Array.from(new Set(selectedArtists.map(a => a.image).filter(Boolean)));
      const loadImg = (src: string): Promise<HTMLImageElement> =>
        new Promise(res => { const img = new Image(); img.crossOrigin = "anonymous"; img.onload = () => res(img); img.onerror = () => res(img); img.src = src; });
      const artistImgs = await Promise.all(uniqueArtists.map(loadImg));

      if (artistImgs[0]?.complete && artistImgs[0].naturalWidth > 0) {
        ctx.save(); ctx.filter = "blur(90px) brightness(0.2) saturate(1.4)";
        ctx.drawImage(artistImgs[0], -300, -300, 1680, 1680); ctx.restore();
      }

      // Vibe-colored radial glow
      const grd = ctx.createRadialGradient(540, 800, 0, 540, 800, 900);
      grd.addColorStop(0, VIBE_COLORS[selectedVibe]?.(0.18) ?? "rgba(34,197,94,0.18)");
      grd.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grd; ctx.fillRect(0, 0, 1080, 1920);

      // ── Header block ──
      const headerBadgeHex = vHex;
      // VibeMixer badge top-center
      ctx.fillStyle = headerBadgeHex;
      ctx.beginPath(); (ctx as any).roundRect(390, 80, 300, 50, 25); ctx.fill();
      ctx.fillStyle = "#000"; ctx.font = "bold 20px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("VIBEMIXER", 540, 113);

      // Playlist name
      const pName = (playlistName || "Sessão VibeMixer").toUpperCase();
      ctx.fillStyle = "#fff"; ctx.textAlign = "center";
      ctx.font = `800 ${pName.length > 16 ? 72 : 92}px sans-serif`;
      ctx.shadowColor = headerBadgeHex; ctx.shadowBlur = 40;
      ctx.fillText(pName.substring(0, 20), 540, 230); ctx.shadowBlur = 0;

      // Vibe label + track count
      ctx.fillStyle = "rgba(255,255,255,0.3)"; ctx.font = "300 30px sans-serif";
      ctx.fillText(`${vibe?.icon ?? ""} ${vibe?.label}  ·  ${playlist.length} FAIXAS`, 540, 295);

      // Divider line
      ctx.strokeStyle = VIBE_COLORS[selectedVibe]?.(0.3) ?? "rgba(34,197,94,0.3)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(80, 325); ctx.lineTo(1000, 325); ctx.stroke();

      // ── Vertical artist list ──
      const rowH = 200;
      const startY = 360;
      const maxArtists = Math.min(selectedArtists.length, 6);

      for (let i = 0; i < maxArtists; i++) {
        const artist = selectedArtists[i];
        const img = artistImgs[i];
        const y = startY + i * rowH;

        // Row background
        ctx.fillStyle = `rgba(255,255,255,${i % 2 === 0 ? 0.03 : 0.015})`;
        (ctx as any).roundRect(60, y + 10, 960, 170, 20);
        ctx.fill();

        // Artist image (square rounded)
        if (img?.complete && img.naturalWidth > 0) {
          ctx.save();
          ctx.beginPath();
          const s = 140;
          (ctx as any).roundRect(90, y + 25, s, s, 16);
          ctx.clip();
          ctx.drawImage(img, 90, y + 25, s, s);
          ctx.restore();
        }

        // Rank number
        ctx.fillStyle = VIBE_COLORS[selectedVibe]?.(0.7) ?? "rgba(34,197,94,0.7)";
        ctx.font = "800 28px sans-serif"; ctx.textAlign = "right";
        ctx.fillText(`${i + 1}`, 260, y + 82);

        // Artist name
        ctx.fillStyle = "#fff"; ctx.font = `700 ${artist.name.length > 18 ? 42 : 52}px sans-serif`; ctx.textAlign = "left";
        ctx.fillText(artist.name.substring(0, 20), 280, y + 90);

        // Separator line
        if (i < maxArtists - 1) {
          ctx.strokeStyle = "rgba(255,255,255,0.06)";
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(90, y + rowH); ctx.lineTo(990, y + rowH); ctx.stroke();
        }
      }

      // ── Bottom watermark ──
      const footerY = startY + maxArtists * rowH + 40;
      ctx.fillStyle = "rgba(255,255,255,0.1)"; ctx.font = "400 24px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("vibemixer.app", 540, footerY);

      canvas.toBlob((blob) => {
        if (!blob) {
          showToast("Erro de memória ao processar imagem", false);
          return;
        }
        const url = URL.createObjectURL(blob);
        setCardPreviewUrl(url); 
        setGenStory(false);
      }, "image/png");
    } catch (e) { 
      console.error(e); 
      showToast("Erro ao gerar card.", false); 
      setGenStory(false);
    }
  };

  // Pre-compute accent color + display artists (selected first, no dupes)
  const carouselAccent = VIBE_HEX[selectedVibe] ?? G;
  const selectedIds = new Set(selectedArtists.map(a => a.id));
  const unselectedTop = topArtists.filter(a => !selectedIds.has(a.id));
  const displayArtists = [...selectedArtists, ...unselectedTop];

  // Loading
  if (status === "loading") return (
    <div className="h-screen flex items-center justify-center" style={{ background: "#050a05" }}>
      <div className="flex gap-1.5 items-end">
        {[28,44,60,44,28].map((h,i) => (
          <div key={i} className="w-1.5 rounded-full" style={{ height: h, background: G, animation: `pulse 1s ease-in-out ${i*0.12}s infinite alternate`, opacity: 0.6 }} />
        ))}
      </div>
      <style>{`@keyframes pulse{to{opacity:1;transform:scaleY(1.3)}}`}</style>
    </div>
  );

  // Login
  if (!session) return (
    <div className="h-screen flex flex-col items-center justify-center overflow-hidden relative" style={{ background: "#050a05", fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,300;0,400;0,600;0,700;0,800;1,800&display=swap');
        *{box-sizing:border-box}
        @keyframes blob{0%,100%{transform:scale(1) translate(0,0)}50%{transform:scale(1.08) translate(30px,-25px)}}
      `}</style>
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div style={{ position:"absolute", top:"-20%", left:"-15%", width:"70vw", height:"70vw", borderRadius:"50%", background:`radial-gradient(circle,${G},transparent 70%)`, opacity:0.07, animation:"blob 20s ease-in-out infinite alternate" }} />
        <div style={{ position:"absolute", bottom:"-20%", right:"-10%", width:"50vw", height:"50vw", borderRadius:"50%", background:`radial-gradient(circle,#16a34a,transparent 70%)`, opacity:0.04, animation:"blob 16s ease-in-out infinite alternate-reverse" }} />
      </div>
      <div className="relative mb-12 text-center">
        <div className="inline-flex items-center gap-3 mb-8">
          <img src="/favicon.png" alt="VibeMixer Logo" style={{ width:48, height:48, borderRadius:16, objectFit:"cover", boxShadow:`0 0 24px rgba(34,197,94,0.4)` }} />
          <span style={{ color:"rgba(255,255,255,0.7)", fontWeight:700, fontSize:22, letterSpacing:"-0.02em" }}>VibeMixer</span>
        </div>
        <h1 style={{ fontSize:"clamp(3rem,10vw,9rem)", fontWeight:800, fontStyle:"italic", color:"#fff", lineHeight:0.9, letterSpacing:"-0.04em", margin:0 }}>
          Seu som,<br/><span style={{ color:G }}>seu mix.</span>
        </h1>
        <p style={{ color:"rgba(255,255,255,0.25)", fontSize:20, marginTop:24, fontWeight:300 }}>Playlists inteligentes dos seus artistas favoritos.</p>
      </div>
      <button onClick={() => signIn("spotify")}
        style={{ padding:"18px 56px", borderRadius:18, fontWeight:700, fontSize:15, letterSpacing:"0.02em", background:"rgba(255,255,255,0.04)", border:`1px solid rgba(34,197,94,0.3)`, color:"#fff", backdropFilter:"blur(20px)", boxShadow:`0 0 40px rgba(34,197,94,0.1)`, cursor:"pointer", transition:"all 0.25s cubic-bezier(0.23,1,0.32,1)", display:"flex", alignItems:"center", gap:12, fontFamily:"inherit" }}
        onMouseEnter={e => { (e.target as HTMLElement).style.transform="scale(1.05)"; (e.target as HTMLElement).style.boxShadow=`0 8px 40px rgba(34,197,94,0.25)`; }}
        onMouseLeave={e => { (e.target as HTMLElement).style.transform="scale(1)"; (e.target as HTMLElement).style.boxShadow=`0 0 40px rgba(34,197,94,0.1)`; }}>
        <span style={{ width:28, height:28, borderRadius:"50%", background:G, color:"#000", display:"flex", alignItems:"center", justifyContent:"center", fontSize:14 }}>♪</span>
        Entrar com Spotify
      </button>
    </div>
  );

  // ══════════════════════════ MAIN APP ══════════════════════════
  return (
    <div style={{ display:"flex", height:"100vh", overflow:"hidden", background:"#050a05", color:"#fff", fontFamily:"'Plus Jakarta Sans', sans-serif", ['--accent' as any]: VIBE_HEX[selectedVibe] ?? G }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,300;0,400;0,600;0,700;0,800;1,800&display=swap');
        *{box-sizing:border-box}

          /* ── Mobile Hardcoded Escapes ── */
        @media (max-width: 768px) {
          .m-sidebar { position: fixed !important; transform: translateX(-100%); transition: transform 0.3s ease; z-index: 50; left: 0; top: 0; bottom: 0; height: 100vh !important; }
          .m-sidebar.open { transform: translateX(0) !important; box-shadow: 0 0 50px rgba(0,0,0,0.8); }
          .m-hide { display: none !important; }
          .m-show { display: flex !important; }
          .m-pad { padding: 24px 16px 24px !important; }
          .m-grid { grid-template-columns: 36px 1fr 36px !important; }
          .m-overlay { display: block !important; position: fixed; inset: 0; background: rgba(0,0,0,0.6); z-index: 40; backdrop-filter: blur(4px); }
          .m-artist-grid { grid-template-columns: 1fr 1fr !important; gap: 12px !important; }
          .m-gen-bar { position: sticky !important; bottom: 16px !important; margin-top: 24px !important; z-index: 100 !important; }
          .m-h2 { font-size: 2.2rem !important; }
          .m-h1 { font-size: 2.6rem !important; }
          .m-action-grid { display: grid !important; grid-template-columns: 1fr 1fr !important; width: 100% !important; gap: 8px !important; }
          .m-action-grid .btn { font-size: 11px !important; padding: 12px 0 !important; width: 100% !important; justify-content: center !important; }
          .m-grid { grid-template-columns: 32px 1fr 40px !important; }
        }
        @media (min-width: 769px) {
          .m-sidebar { position: relative !important; transform: none !important; }
          .m-overlay { display: none !important; }
          .m-show { display: none !important; }
        }

        ::-webkit-scrollbar{width:3px;height:3px}
        ::-webkit-scrollbar-thumb{background:${VIBE_HEX[selectedVibe]}44;border-radius:10px}
         ::-webkit-scrollbar-track{background:transparent}

         /* ── Glass ── */
         .glass{background:rgba(255,255,255,0.03);backdrop-filter:blur(24px) saturate(180%);border:1px solid rgba(255,255,255,0.06)}
         .glass-g{background:rgba(34,197,94,0.06);backdrop-filter:blur(24px);border:1px solid rgba(34,197,94,0.18)}

         /* ── Buttons ── */
         .btn{transition:transform 0.22s cubic-bezier(0.34,1.56,0.64,1),box-shadow 0.22s ease,filter 0.18s ease,background 0.18s ease,border-color 0.18s ease,color 0.18s ease;cursor:pointer;will-change:transform}
         .btn:hover{transform:translateY(-3px) scale(1.03);filter:brightness(1.12);box-shadow:0 8px 24px ${VIBE_HEX[selectedVibe]}33}
         .btn:active{transform:scale(0.93)!important;box-shadow:none!important;filter:brightness(0.9)!important}

         /* ── Artist cards ── */
         .artist-card{transition:transform 0.38s cubic-bezier(0.34,1.56,0.64,1),box-shadow 0.3s ease;will-change:transform}
         .artist-card:hover{transform:translateY(-12px) scale(1.07);box-shadow:0 20px 48px ${VIBE_HEX[selectedVibe]}55}
         .artist-card:active{transform:scale(0.96)}

         /* ── Track rows ── */
         .track-row{transition:background 0.2s ease,border-left-color 0.2s ease;border-radius:14px;border-left:2px solid transparent}
         .track-row:hover{background:${VIBE_HEX[selectedVibe]}14;border-left-color:${VIBE_HEX[selectedVibe]}aa}
        .track-row:hover .del-btn{opacity:1;transform:scale(1)}
        .del-btn{opacity:0;transform:scale(0.8);transition:opacity 0.2s ease,transform 0.2s cubic-bezier(0.34,1.56,0.64,1)}

        .track-row:hover .drag-icon{display:inline-block!important; color:${VIBE_HEX[selectedVibe]}}
        .track-row:hover .idx-num{display:none!important}

        /* ── Entrance animations ── */
        @keyframes fadeUp{
          from{opacity:0;transform:translateY(28px);filter:blur(8px)}
          to{opacity:1;transform:translateY(0);filter:blur(0)}
        }
        .fade-up{animation:fadeUp 0.55s cubic-bezier(0.23,1,0.32,1) both}

        @keyframes scaleIn{
          from{opacity:0;transform:scale(0.88)}
          to{opacity:1;transform:scale(1)}
        }
        .scale-in{animation:scaleIn 0.35s cubic-bezier(0.34,1.56,0.64,1) both}

        @keyframes rowIn{
          from{opacity:0;transform:translateX(-14px);filter:blur(4px)}
          to{opacity:1;transform:translateX(0);filter:blur(0)}
        }
        .row-in{animation:rowIn 0.38s cubic-bezier(0.23,1,0.32,1) both}

        @keyframes popIn{
          0%{transform:scale(0.7);opacity:0}
          60%{transform:scale(1.08);opacity:1}
          100%{transform:scale(1);opacity:1}
        }
        .pop-in{animation:popIn 0.35s cubic-bezier(0.34,1.56,0.64,1) both}

        /* ── Ambient blobs ── */
        @keyframes blob{
          0%{transform:scale(1) translate(0,0) rotate(0deg)}
          33%{transform:scale(1.07) translate(28px,-22px) rotate(2deg)}
          66%{transform:scale(0.96) translate(-18px,14px) rotate(-1deg)}
          100%{transform:scale(1) translate(0,0) rotate(0deg)}
        }
        .blob{animation:blob 22s ease-in-out infinite alternate}

        /* ── Shimmer ── */
        @keyframes shimmer{
          from{background-position:-700px 0}
          to{background-position:700px 0}
        }
        .shimmer{background:linear-gradient(90deg,transparent,rgba(34,197,94,0.18),transparent);background-size:700px;animation:shimmer 2s ease-in-out infinite}

        /* ── Spinner ── */
        @keyframes spin{to{transform:rotate(360deg)}}
        .spin{animation:spin 0.75s cubic-bezier(0.4,0,0.6,1) infinite;display:inline-block}

        /* ── Glow pulse (dot indicators, etc) ── */
        @keyframes glowPulse{
          0%,100%{opacity:1;box-shadow:0 0 4px rgba(34,197,94,0.6)}
          50%{opacity:0.35;box-shadow:0 0 12px rgba(34,197,94,0.9)}
        }
        .pulse-g{animation:glowPulse 1.6s ease-in-out infinite}

        /* ── Shuffle shake ── */
        @keyframes shake{
          0%,100%{transform:translateX(0) rotate(0)}
          20%{transform:translateX(-6px) rotate(-3deg)}
          40%{transform:translateX(6px) rotate(3deg)}
          60%{transform:translateX(-4px) rotate(-2deg)}
          80%{transform:translateX(4px) rotate(2deg)}
        }
        .shuffling{animation:shake 0.45s ease-in-out}

        /* ── Slider ── */
        input[type=range]{-webkit-appearance:none;background:transparent;width:100%}
        input[type=range]::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:rgba(255,255,255,0.07)}
        input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;border-radius:50%;background:${carouselAccent};margin-top:-7px;box-shadow:0 0 16px ${carouselAccent}bb,0 0 0 3px ${carouselAccent}28;cursor:pointer;transition:transform 0.18s cubic-bezier(0.34,1.56,0.64,1),box-shadow 0.18s ease}
        input[type=range]:active::-webkit-slider-thumb{transform:scale(1.5);box-shadow:0 0 26px ${carouselAccent},0 0 0 5px ${carouselAccent}33}

        /* ── Carousel ── */
        .carousel{overflow-x:auto;scrollbar-width:none;cursor:grab;-webkit-user-select:none;user-select:none;scroll-behavior:smooth}
        .carousel:active{cursor:grabbing}
        .carousel::-webkit-scrollbar{display:none}

        /* ── Artist card hover ── */
        .artist-card:hover > div:first-child{opacity:1!important;transition:opacity 0.2s ease}

        /* ── Vibe card selected pop ── */
        @keyframes vibePop{
          0%{transform:scale(1)}
          40%{transform:scale(1.06)}
          100%{transform:scale(1)}
        }
        .vibe-selected{animation:vibePop 0.35s cubic-bezier(0.34,1.56,0.64,1)}
      `}</style>

      {/* Ambient BG */}
      <div style={{ position:"fixed", inset:0, pointerEvents:"none", zIndex:0, overflow:"hidden" }}>
        <div className="blob" style={{ position:"absolute", top:"-20%", left:"-15%", width:"65vw", height:"65vw", borderRadius:"50%", background:`radial-gradient(circle,${G},transparent 70%)`, opacity:0.06 }} />
        <div className="blob" style={{ position:"absolute", bottom:"-25%", right:"-10%", width:"55vw", height:"55vw", borderRadius:"50%", background:"radial-gradient(circle,#15803d,transparent 70%)", opacity:0.04, animationDelay:"8s" }} />
        <svg style={{ position:"absolute", inset:0, width:"100%", height:"100%", opacity:0.018 }}><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>
      </div>

      {/* Toast */}
      {toast.show && (
        <div className="fade-up glass" style={{ position:"fixed", top:20, left:"50%", transform:"translateX(-50%)", zIndex:999, padding:"10px 24px", borderRadius:99, fontSize:12, fontWeight:600, letterSpacing:"0.04em", boxShadow:"0 8px 32px rgba(0,0,0,0.4)", color: toast.ok ? G : "#f87171", borderColor: toast.ok ? "rgba(34,197,94,0.3)" : "rgba(248,113,113,0.3)", whiteSpace:"nowrap" }}>
          {toast.msg}
        </div>
      )}

      {/* MOBILE OVERLAY */}
      {mobileMenuOpen && (
        <div className="m-overlay" onClick={() => setMobileMenuOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 40, backdropFilter: "blur(4px)" }} />
      )}

      {/* ═══════════ SIDEBAR ═══════════ */}
      <aside className={`m-sidebar ${mobileMenuOpen ? "open" : ""} flex flex-col shrink-0`}
        style={{ width:280, height:"100dvh", background:"rgba(4,10,4,0.85)", backdropFilter:"blur(30px)", borderRight:"1px solid rgba(34,197,94,0.07)" }}>

        {/* Close Button on Mobile */}
        <button className="m-show btn absolute" onClick={() => setMobileMenuOpen(false)}
          style={{ top:22, right:18, width:32, height:32, background:"rgba(255,255,255,0.05)", borderRadius:"10px", color:"#fff", border:"1px solid rgba(255,255,255,0.1)", alignItems:"center", justifyContent:"center", zIndex:10 }}>✕</button>

        {/* Logo */}
        <div style={{ padding:"22px 50px 18px 22px", borderBottom:"1px solid rgba(255,255,255,0.04)" }}>
          <div className="btn" style={{ display:"flex", alignItems:"center", gap:12, cursor:"pointer" }} onClick={() => { setStep("artists"); setActiveSavedId(null); setMobileMenuOpen(false); }}>
            <img src="/favicon.png" alt="VibeMixer Logo" style={{ width:38, height:38, borderRadius:12, objectFit:"cover", boxShadow:`0 0 20px rgba(34,197,94,0.35)`, flexShrink:0 }} />
            <span style={{ fontWeight:700, fontSize:16, color:"rgba(255,255,255,0.85)", letterSpacing:"-0.02em" }}>VibeMixer</span>
          </div>
        </div>

        {/* Tab switcher */}
        <div style={{ display:"flex", gap:4, padding:"12px 14px", margin:"0", background:"rgba(255,255,255,0.01)" }}>
          {(["config","library"] as const).map(tab => (
            <button key={tab} className="btn" onClick={() => setSidebarTab(tab)}
              style={{ flex:1, padding:"8px 0", borderRadius:10, fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.1em", border:"none", cursor:"pointer", transition:"all 0.2s", background: sidebarTab===tab ? `${carouselAccent}1f` : "transparent", color: sidebarTab===tab ? carouselAccent : "rgba(255,255,255,0.25)", fontFamily:"inherit", outline: sidebarTab===tab ? `1px solid ${carouselAccent}40` : "1px solid transparent" }}>
              {tab === "config" ? "⚙ Config" : "📁 Biblioteca"}
            </button>
          ))}
        </div>

        {/* Config tab */}
        {sidebarTab === "config" && (
          <div className="fade-up" style={{ flex:1, overflowY:"auto", padding:"16px 14px", display:"flex", flexDirection:"column", gap:16 }}>

            {/* Vibes */}
            <div>
              <p style={{ fontSize:9, fontWeight:700, color:"rgba(255,255,255,0.2)", textTransform:"uppercase", letterSpacing:"0.4em", marginBottom:12 }}>Frequência</p>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
                {VIBES.map(v => (
                  <button key={v.id} className="btn" onClick={() => setSelectedVibe(v.id)}
                    style={{ position:"relative", padding:"14px 12px", borderRadius:14, textAlign:"left", cursor:"pointer", overflow:"hidden", background: selectedVibe===v.id ? `${VIBE_HEX[v.id]}1a` : "rgba(255,255,255,0.02)", border:`1px solid ${selectedVibe===v.id ? `${VIBE_HEX[v.id]}59` : "rgba(255,255,255,0.05)"}`, fontFamily:"inherit", transition:"all 0.22s cubic-bezier(0.23,1,0.32,1)" }}>
                    {selectedVibe === v.id && <div className="shimmer" style={{ position:"absolute", inset:0 }} />}
                    <span style={{ display:"block", fontSize:20, marginBottom:8, position:"relative", zIndex:1 }}>{v.icon}</span>
                    <span style={{ display:"block", fontSize:10, fontWeight:700, color: selectedVibe===v.id ? VIBE_HEX[v.id] : "rgba(255,255,255,0.5)", position:"relative", zIndex:1 }}>{v.label}</span>
                    <span style={{ display:"block", fontSize:9, color:"rgba(255,255,255,0.18)", marginTop:3, position:"relative", zIndex:1 }}>{v.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Density */}
            <div className="glass" style={{ borderRadius:14, padding:"14px 16px", transition:"border-color 0.2s", borderColor: isDragging ? `${carouselAccent}66` : undefined }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
                <p style={{ fontSize:9, fontWeight:700, color:"rgba(255,255,255,0.2)", textTransform:"uppercase", letterSpacing:"0.4em", margin:0 }}>Densidade</p>
                <span style={{ fontWeight:700, fontSize:14, color: isDragging ? carouselAccent : "rgba(255,255,255,0.7)", transform: isDragging ? "scale(1.25)" : "scale(1)", display:"inline-block", transition:"all 0.2s" }}>
                  {tracksPerArtist}<span style={{ color:"rgba(255,255,255,0.2)", fontSize:10, fontWeight:400 }}> /art</span>
                </span>
              </div>
              <input type="range" min={1} max={10} value={tracksPerArtist}
                onChange={e => setTracksPerArtist(Number(e.target.value))}
                onMouseDown={() => setIsDragging(true)} onMouseUp={() => setIsDragging(false)}
                onTouchStart={() => setIsDragging(true)} onTouchEnd={() => setIsDragging(false)} />
            </div>

            {/* Selected chips */}
            {selectedArtists.length > 0 && (
              <div>
                <p style={{ fontSize:9, fontWeight:700, color:"rgba(255,255,255,0.2)", textTransform:"uppercase", letterSpacing:"0.4em", marginBottom:10 }}>Artistas</p>
                <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                  {selectedArtists.map(a => (
                    <button key={a.id} className="btn" onClick={() => toggleArtist(a)}
                      style={{ display:"flex", alignItems:"center", gap:6, padding:"6px 12px", borderRadius:99, fontSize:11, fontWeight:600, background:`${carouselAccent}14`, border:`1px solid ${carouselAccent}38`, color:carouselAccent, cursor:"pointer", fontFamily:"inherit" }}>
                      {a.name.substring(0,12)} <span style={{ opacity:0.4, fontSize:10 }}>✕</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Library tab */}
        {sidebarTab === "library" && (
          <div className="fade-up" style={{ flex:1, overflowY:"auto", padding:"14px", display:"flex", flexDirection:"column", gap:6 }}>
            {savedPlaylists.length === 0
              ? <p style={{ fontSize:11, color:"rgba(255,255,255,0.15)", fontStyle:"italic", paddingTop:12 }}>Nenhum mix salvo ainda.</p>
              : savedPlaylists.map(p => (
                <div key={p.id} className="btn"
                  style={{ display:"flex", alignItems:"center", gap:12, padding:"10px 12px", borderRadius:14, cursor:"pointer", background: activeSavedId===p.id ? "rgba(34,197,94,0.08)" : "rgba(255,255,255,0.02)", border:`1px solid ${activeSavedId===p.id ? "rgba(34,197,94,0.22)" : "rgba(255,255,255,0.04)"}`, position:"relative" }}
                  onClick={() => { setPlaylist(p.tracks); setPlaylistName(p.name); setActiveSavedId(p.id); setSelectedVibe(p.vibe); setStep("playlist"); }}>
                  {p.coverImage
                    ? <img src={p.coverImage} style={{ width:40, height:40, borderRadius:10, objectFit:"cover", flexShrink:0 }} />
                    : <div style={{ width:40, height:40, borderRadius:10, background:"rgba(34,197,94,0.1)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}><span style={{ color:G }}>♪</span></div>}
                  <div style={{ minWidth:0, flex:1 }}>
                    <p style={{ fontSize:12, fontWeight:600, margin:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", color: activeSavedId===p.id ? G : "rgba(255,255,255,0.8)" }}>{p.name}</p>
                    <p style={{ fontSize:9, color:"rgba(255,255,255,0.2)", textTransform:"uppercase", letterSpacing:"0.1em", margin:"3px 0 0" }}>{p.tracks.length} faixas · {p.date}</p>
                  </div>
                  <button className="btn" title="Deletar da Biblioteca"
                    onClick={e => { e.stopPropagation(); deleteFromLibrary(p.id); }}
                    style={{ fontSize:16, color:"rgba(255,255,255,0.25)", background:"none", border:"none", cursor:"pointer", padding:"6px", display:"flex", alignItems:"center", justifyContent:"center", borderRadius:8, fontFamily:"inherit" }}
                    onMouseEnter={e => { e.currentTarget.style.color="#f87171"; e.currentTarget.style.background="rgba(248,113,113,0.1)"; }}
                    onMouseLeave={e => { e.currentTarget.style.color="rgba(255,255,255,0.25)"; e.currentTarget.style.background="none"; }}>
                    🗑️
                  </button>
                </div>
              ))}
          </div>
        )}

        {/* User */}
        <div style={{ padding:"14px 18px", borderTop:"1px solid rgba(255,255,255,0.04)" }}>
          <p style={{ fontSize:11, color:"rgba(255,255,255,0.2)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", marginBottom:8 }}>{session.user?.name}</p>
          <button className="btn" onClick={() => signOut()}
            style={{ fontSize:10, color:"rgba(255,255,255,0.15)", background:"none", border:"none", cursor:"pointer", fontWeight:600, textTransform:"uppercase", letterSpacing:"0.15em", fontFamily:"inherit", padding:0 }}
            onMouseEnter={e => (e.currentTarget.style.color="#f87171")}
            onMouseLeave={e => (e.currentTarget.style.color="rgba(255,255,255,0.15)")}>
            Encerrar sessão
          </button>
        </div>
      </aside>

      {/* ═══════════ MAIN ═══════════ */}
      <main className="flex-1 overflow-y-auto z-10 relative h-[100dvh]">

        {/* Hamburger Menu on Mobile */}
        <button className="m-show btn" onClick={() => setMobileMenuOpen(true)}
          style={{ position:"fixed", top: 12, right: 12, width:40, height:40, borderRadius:12, background:"rgba(24,30,24,0.95)", border:"1px solid rgba(255,255,255,0.08)", alignItems:"center", justifyContent:"center", color:"#fff", fontSize:18, backdropFilter:"blur(16px)", zIndex:300, boxShadow:"0 8px 32px rgba(0,0,0,0.4)" }}>
          ☰
        </button>

        {/* Artists step */}
        {step === "artists" && (
          <div className="fade-up m-pad px-4 py-8 md:px-10 md:py-12" style={{ maxWidth:860, margin:"0 auto", paddingBottom: 110 }}>

            <header style={{ marginBottom:28, paddingRight: 48 }}>
              <h2 className="m-h2" style={{ fontSize:"clamp(2rem,4.5vw,3.8rem)", fontWeight:800, fontStyle:"italic", lineHeight:0.95, letterSpacing:"-0.04em", margin:"0 0 12px", color:"#fff" }}>
                Monte sua <span style={{ color:carouselAccent, transition:"color 0.3s" }}>frequência.</span>
              </h2>
              <p style={{ color:"rgba(255,255,255,0.22)", fontSize:13, fontWeight:300 }}>Clique para selecionar · Arraste o carrossel</p>
            </header>

            {/* Search */}
            <div style={{ position:"relative", marginBottom:28 }}>
              <div className="glass" style={{ borderRadius:18, overflow:"visible", borderColor: searchQuery ? "rgba(34,197,94,0.3)" : undefined, display:"flex", alignItems:"center" }}>
                <span style={{ paddingLeft:16, color:"rgba(255,255,255,0.2)", fontSize:16, flexShrink:0 }}>
                  {searching ? <span className="spin">⟳</span> : "⌕"}
                </span>
                <input type="text" placeholder="Buscar artista no Spotify..."
                  value={searchQuery} onChange={e => handleSearch(e.target.value)}
                  style={{ flex:1, padding:"16px 16px", background:"transparent", border:"none", outline:"none", fontSize:14, fontWeight:400, color:"#fff", fontFamily:"inherit" }} />
              </div>
              {searchResults.length > 0 && (
                <div className="fade-up" style={{ position:"absolute", top:"calc(100% + 8px)", left:0, right:0, zIndex:200, borderRadius:18, overflow:"hidden", boxShadow:"0 20px 60px rgba(0,0,0,0.8)", background:"rgba(6,14,6,0.98)", backdropFilter:"blur(32px)", border:"1px solid rgba(34,197,94,0.3)" }}>
                    {searchResults.map(a => (
                      <div key={a.id} className="btn"
                        style={{ display:"flex", alignItems:"center", gap:16, padding:"14px 18px", borderBottom:"1px solid rgba(255,255,255,0.03)", cursor:"pointer" }}
                        onMouseEnter={e => (e.currentTarget.style.background="rgba(34,197,94,0.05)")}
                        onMouseLeave={e => (e.currentTarget.style.background="transparent")}
                        onClick={() => { toggleArtist(a); setSearchResults([]); setSearchQuery(""); }}>
                        {a.image ? <img src={a.image} style={{ width:40, height:40, borderRadius:"50%", objectFit:"cover" }} /> : <div style={{ width:40, height:40, borderRadius:"50%", background:"rgba(34,197,94,0.1)", display:"flex", alignItems:"center", justifyContent:"center" }}><span style={{ color:G }}>♪</span></div>}
                        <span style={{ fontWeight:600, fontSize:14 }}>{a.name}</span>
                        {selectedArtists.find(x => x.id === a.id) && <span style={{ marginLeft:"auto", fontSize:11, fontWeight:700, color:G }}>✓</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Artists grid */}
              <div style={{ marginBottom:16, padding:"0", overflow:"visible" }}>
                <div className="m-artist-grid" style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(140px, 1fr))", gap:16, overflow:"visible" }}>
                {displayArtists.map((a, i) => {
                  const sel = !!selectedArtists.find(x => x.id === a.id);
                  return (
                    <div key={a.id} className={`artist-card ${sel ? "pop-in" : ""}`}
                      onClick={() => toggleArtist(a)}
                      style={{ display:"flex", flexDirection:"column", alignItems:"center", cursor:"pointer", borderRadius:22, background:"rgba(255,255,255,0.04)", paddingBottom:8, animationDelay:`${i*0.04}s`, overflow:"visible" }}>
                      <div style={{ position:"relative", width:"100%", aspectRatio:"1", borderRadius:22, overflow:"hidden", marginBottom:10, boxShadow: sel ? `0 0 0 2.5px ${carouselAccent}, 0 0 22px ${carouselAccent}55, 0 4px 18px rgba(0,0,0,0.5)` : "0 2px 12px rgba(0,0,0,0.3)", opacity: sel ? 1 : 0.5, transition:"all 0.35s cubic-bezier(0.23,1,0.32,1)" }}>
                        <img src={a.image} alt={a.name} style={{ width:"100%", height:"100%", objectFit:"cover", transition:"transform 0.5s", display:"block" }}
                          onMouseEnter={e => (e.currentTarget.style.transform="scale(1.08)")}
                          onMouseLeave={e => (e.currentTarget.style.transform="scale(1)")} />
                        {sel && (
                          <div style={{ position:"absolute", inset:0, display:"flex", alignItems:"center", justifyContent:"center", background:`${carouselAccent}26` }}>
                            <div style={{ width:30, height:30, borderRadius:"50%", background:carouselAccent, display:"flex", alignItems:"center", justifyContent:"center" }}>
                              <span style={{ color:"#000", fontWeight:900, fontSize:13 }}>✓</span>
                            </div>
                          </div>
                        )}
                      </div>
                      <p className="artist-name" style={{ fontSize:11, fontWeight:600, textAlign:"center", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", width:"100%", margin:0, color: sel ? carouselAccent : "rgba(255,255,255,0.4)", transition:"color 0.2s" }}>{a.name}</p>
                    </div>
                  );
                })}
                </div>
              </div>


            {/* Generate button — sticky wrapper */}
            <div className="m-gen-bar" style={{ position:"sticky", bottom:32, zIndex:100, transition:"all 0.4s cubic-bezier(0.23,1,0.32,1)", opacity: selectedArtists.length > 0 ? 1 : 0.5, pointerEvents: selectedArtists.length > 0 ? "auto" : "none", display:"flex", justifyContent:"center" }}>
              <button className="btn m-gen-btn" onClick={generatePlaylist} disabled={generating || selectedArtists.length === 0}
                style={{ position:"relative", width:"100%", padding:"20px 0", borderRadius:22, fontWeight:700, fontSize:15, display:"flex", alignItems:"center", justifyContent:"center", gap:14, background:`${carouselAccent}1a`, border:`1px solid ${carouselAccent}${generating ? "33" : "66"}`, color:carouselAccent, boxShadow: `0 16px 48px rgba(0,0,0,0.6), ${generating ? "none" : `0 8px 40px ${carouselAccent}1f`}`, cursor:(generating || selectedArtists.length === 0) ? "not-allowed" : "pointer", overflow:"hidden", backdropFilter:"blur(16px)", WebkitBackdropFilter:"blur(16px)", fontFamily:"inherit", transition:"all 0.3s cubic-bezier(0.23,1,0.32,1)" }}>
                {generating && <div className="shimmer" style={{ position:"absolute", inset:0 }} />}
                {generating && <div style={{ position:"absolute", inset:0, right:`${100-progress}%`, background:`${carouselAccent}0f`, transition:"right 0.3s" }} />}
                <span style={{ position:"relative", zIndex:1, display:"flex", alignItems:"center", gap:12 }}>
                  {generating ? (
                    <><span className="spin" style={{ width:18, height:18, border:`2px solid ${carouselAccent}`, borderTopColor:"transparent", borderRadius:"50%", display:"inline-block" }} />Sintetizando {progress}%</>
                  ) : (
                    <>Gerar Mix<span style={{ width:28, height:28, borderRadius:"50%", background:carouselAccent, color:"#000", display:"flex", alignItems:"center", justifyContent:"center", fontSize:12, fontWeight:900 }}>{selectedArtists.length}</span></>
                  )}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Playlist step */}
        {step === "playlist" && (
          <div className="fade-up m-pad px-4 py-8 md:px-10 md:py-12" style={{ maxWidth:860, margin:"0 auto" }}>

            {/* Action bar */}
            <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:32, flexWrap:"wrap", gap:16 }}>
              <button className="btn" onClick={() => setStep("artists")}
                style={{ display:"flex", alignItems:"center", gap:8, padding:"12px 20px", borderRadius:14, fontSize:13, fontWeight:700, color:"#fff", background:"rgba(255,255,255,0.1)", border:"1px solid rgba(255,255,255,0.15)", cursor:"pointer", fontFamily:"inherit" }}>
                ← Voltar
              </button>
              <div className="m-action-grid" style={{ display:"flex", gap:8, flexWrap:"wrap", justifyContent:"flex-end" }}>
                <button className="btn" onClick={shufflePlaylist} disabled={shuffling}
                  style={{ display:"flex", alignItems:"center", gap:8, padding:"10px 18px", borderRadius:14, fontSize:12, fontWeight:700, color:"rgba(255,255,255,0.7)", background:"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.08)", cursor:"pointer", fontFamily:"inherit", opacity: shuffling ? 0.5 : 1 }}>
                   <span>{shuffling ? "⟳" : "🔀"}</span> Embaralhar
                </button>
                <button className="btn" onClick={generateStory} disabled={genStory}
                  style={{ display:"flex", alignItems:"center", gap:8, padding:"10px 18px", borderRadius:14, fontSize:12, fontWeight:700, color:"rgba(255,255,255,0.7)", background:"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.08)", cursor:"pointer", fontFamily:"inherit", opacity: genStory ? 0.5 : 1 }}>
                   <span>{genStory ? "⟳" : "📸"}</span> Vibe Card
                </button>
                <button className="btn" onClick={savePlaylist}
                  style={{ display:"flex", alignItems:"center", gap:8, padding:"10px 18px", borderRadius:14, fontSize:12, fontWeight:700, color:"rgba(255,255,255,0.7)", background:"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.08)", cursor:"pointer", fontFamily:"inherit" }}>
                   <span>💾</span> Salvar
                </button>
                <button className="btn glass-g" onClick={exportToSpotify} disabled={exporting || !playlist.length}
                  style={{ display:"flex", alignItems:"center", gap:8, padding:"10px 22px", borderRadius:14, fontSize:12, fontWeight:700, color:G, border:`1px solid ${G}33`, cursor:"pointer", fontFamily:"inherit", opacity: (exporting||!playlist.length) ? 0.4 : 1 }}>
                   <span>{exporting ? "⟳" : "⚡"}</span> Exportar
                </button>
              </div>
            </div>

            {/* Header */}
            <header style={{ marginBottom:28 }}>
              <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:14 }}>
                <span className="pulse-g" style={{ width:6, height:6, borderRadius:"50%", background:G, display:"inline-block" }} />
                <p style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.4em", color:G, margin:0 }}>Mix finalizado</p>
              </div>
              {editingTitle ? (
                <input autoFocus value={playlistName}
                  onChange={e => setPlaylistName(e.target.value)}
                  onBlur={() => setEditingTitle(false)}
                  onKeyDown={e => e.key==="Enter" && setEditingTitle(false)}
                  style={{ fontSize:"clamp(1.8rem,4vw,3.2rem)", fontWeight:800, fontStyle:"italic", letterSpacing:"-0.04em", background:"transparent", border:"none", borderBottom:`2px solid ${G}`, outline:"none", width:"100%", color:"#fff", fontFamily:"inherit" }} />
              ) : (
                <h1 className="m-h1" onClick={() => setEditingTitle(true)}
                  style={{ fontSize:"clamp(1.8rem,4vw,3.2rem)", fontWeight:800, fontStyle:"italic", letterSpacing:"-0.04em", lineHeight:1, cursor:"pointer", margin:0, transition:"opacity 0.2s" }}
                  onMouseEnter={e => (e.currentTarget.style.opacity="0.6")}
                  onMouseLeave={e => (e.currentTarget.style.opacity="1")}>
                  {playlistName || "Sessão VibeMixer"}
                </h1>
              )}
              <div style={{ display:"flex", alignItems:"center", gap:14, marginTop:16, fontSize:10, color:"rgba(255,255,255,0.22)", fontWeight:500, textTransform:"uppercase", letterSpacing:"0.15em", flexWrap:"wrap" }}>
                <span>{playlist.length} faixas</span><span>·</span>
                <span>~{Math.round(playlist.length * 3.5)} min</span><span>·</span>
                <span style={{ color:G }}>{VIBES.find(v=>v.id===selectedVibe)?.label}</span>
              </div>
            </header>

            {/* Cover carousel */}
            {playlist.length > 0 && (
              <div style={{ marginBottom:32 }}>
                <p style={{ fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.15em", color:"rgba(255,255,255,0.4)", marginBottom:12 }}>Álbuns presentes neste mix</p>
                <div style={{ position:"relative" }}>
                  <button className="btn" onClick={() => carouselRef.current?.scrollBy({ left: -300, behavior: 'smooth' })}
                    style={{ position:"absolute", left:-16, top:"50%", transform:"translateY(-50%)", zIndex:10, width:32, height:32, borderRadius:12, background:"rgba(0,0,0,0.6)", border:"1px solid rgba(255,255,255,0.1)", color:"#fff", display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", backdropFilter:"blur(8px)" }}>‹</button>

                  <div ref={carouselRef} className="carousel" style={{ display:"flex", gap:14, paddingBottom:6, borderRadius:16 }}>
                    {playlist.reduce((acc, t) => {
                      if (t.albumName && !acc.find(x => x.albumName === t.albumName)) acc.push(t);
                      else if (!t.albumName && !acc.find(x => x.image === t.image)) acc.push(t);
                      return acc;
                    }, [] as Track[]).slice(0, 30).map((t,i) => {
                      const pid = `album-${i}-${t.name}`;
                      const isClicked = activeAlbum === pid;
                      return (
                        <div key={i} className="btn"
                          style={{ flexShrink:0, width:96, height:96, borderRadius:16, overflow:"hidden", position:"relative", cursor:"pointer", border: isClicked ? `2px solid ${G}` : "2px solid transparent", boxShadow: isClicked ? `0 0 24px rgba(34,197,94,0.4)` : "0 4px 14px rgba(0,0,0,0.4)", transition:"all 0.2s" }}
                          onClick={() => setActiveAlbum(isClicked ? null : pid)}>
                          <img src={t.image} alt={t.name} style={{ width:"100%", height:"100%", objectFit:"cover", filter: isClicked ? "brightness(0.2) blur(3px)" : "none", transition:"filter 0.3s" }} />
                          <div style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.3)", display:"flex", alignItems:"center", justifyContent:"center", opacity: isClicked ? 1 : 0, transition:"opacity 0.2s" }}>
                            <span style={{ fontSize:isClicked ? 11 : 16, fontWeight:800, color:"#fff", textAlign:"center", padding:"0 6px", lineHeight:1.3, display:"flex", flexDirection:"column", gap:4 }}>
                              {isClicked ? (
                                <>
                                  <span style={{ display:"-webkit-box", WebkitLineClamp:3, WebkitBoxOrient:"vertical", overflow:"hidden", textOverflow:"ellipsis" }}>{t.albumName || t.name}</span>
                                  {t.albumType && <span style={{ fontSize:9, color:G, textTransform:"uppercase", letterSpacing:"0.1em" }}>{(t.albumType === "single" || t.albumType === "compilation") ? "Single" : "Álbum"}</span>}
                                </>
                              ) : "👁"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button className="btn" onClick={() => carouselRef.current?.scrollBy({ left: 300, behavior: 'smooth' })}
                    style={{ position:"absolute", right:-16, top:"50%", transform:"translateY(-50%)", zIndex:10, width:32, height:32, borderRadius:12, background:"rgba(0,0,0,0.6)", border:"1px solid rgba(255,255,255,0.1)", color:"#fff", display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", backdropFilter:"blur(8px)" }}>›</button>
                </div>
              </div>
            )}

            {/* Track Search */}
            <div style={{ position:"relative", marginBottom:28, zIndex:150 }}>
              <div className="glass" style={{ borderRadius:16, borderColor: trackSearchQuery ? "rgba(34,197,94,0.3)" : undefined, display:"flex", alignItems:"center", padding:"4px 0" }}>
                <span style={{ paddingLeft:16, color:"rgba(255,255,255,0.2)", fontSize:16, flexShrink:0 }}>
                  {trackSearching ? <span className="spin">⟳</span> : "+"}
                </span>
                <input type="text" placeholder="Pesquisar música para adicionar..."
                  value={trackSearchQuery} onChange={e => handleTrackSearch(e.target.value)}
                  style={{ flex:1, padding:"12px 14px", background:"transparent", border:"none", outline:"none", fontSize:13, fontWeight:500, color:"#fff", fontFamily:"inherit" }} />
              </div>
              {trackSearchResults.length > 0 && (
                <div className="fade-up" style={{ position:"absolute", top:"calc(100% + 8px)", left:0, right:0, zIndex:300, borderRadius:16, overflow:"hidden", boxShadow:"0 20px 60px rgba(0,0,0,0.8)", background:"rgba(6,14,6,0.98)", backdropFilter:"blur(32px)", border:"1px solid rgba(34,197,94,0.3)" }}>
                  {trackSearchResults.map((t, i) => (
                    <div key={i} className="btn"
                      style={{ display:"flex", alignItems:"center", gap:14, padding:"10px 14px", borderBottom:"1px solid rgba(255,255,255,0.03)", cursor:"pointer" }}
                      onMouseEnter={e => (e.currentTarget.style.background="rgba(34,197,94,0.05)")}
                      onMouseLeave={e => (e.currentTarget.style.background="transparent")}
                      onClick={() => {
                        setPlaylist(prev => [...prev, t]);
                        setTrackSearchResults([]);
                        setTrackSearchQuery("");
                      }}>
                      {t.image ? <img src={t.image} style={{ width:36, height:36, borderRadius:8, objectFit:"cover" }} /> : <div style={{ width:36, height:36, borderRadius:8, background:"rgba(34,197,94,0.1)", display:"flex", alignItems:"center", justifyContent:"center" }}><span style={{ color:G }}>♪</span></div>}
                      <div style={{ flex:1, overflow:"hidden" }}>
                        <p style={{ fontWeight:600, fontSize:13, margin:0, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{t.name}</p>
                        <p style={{ fontSize:10, color:"rgba(255,255,255,0.4)", margin:"2px 0 0", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{t.artist} — {t.albumName}</p>
                      </div>
                      <span style={{ fontSize:20, color:"rgba(255,255,255,0.2)" }}>+</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Track table */}
            <div className="glass" style={{ borderRadius:20, overflow:"hidden" }}>
              <div className="m-grid grid grid-cols-[36px_1fr_36px] md:grid-cols-[36px_1fr_150px_64px_36px] items-center gap-0 px-4 py-3 border-b" style={{ borderBottomColor: "rgba(255,255,255,0.04)", fontSize:9, fontWeight:700, color:"rgba(255,255,255,0.15)", textTransform:"uppercase", letterSpacing:"0.35em" }}>
                <span>#</span><span>Faixa</span><span className="m-hide">Artista</span><span className="m-hide" style={{ textAlign:"right" }}>Plays</span><span />
              </div>
              <div style={{ opacity: shuffling ? 0 : 1, transition:"opacity 0.3s" }}>
                {playlist.map((t, i) => {
                  const pid = `${i}-${t.name}`;
                  const isP = playingId === pid;
                  return (
                    <div key={pid} className="track-row row-in m-grid grid grid-cols-[36px_1fr_36px] md:grid-cols-[36px_1fr_150px_64px_36px] items-center px-4 py-2"
                      draggable
                      onDragStart={() => setDraggedIdx(i)}
                      onDragEnter={() => setDragOverIdx(i)}
                      onDragOver={e => e.preventDefault()}
                      onDragEnd={() => {
                        if (draggedIdx !== null && dragOverIdx !== null && draggedIdx !== dragOverIdx) {
                          const arr = [...playlist];
                          const item = arr.splice(draggedIdx, 1)[0];
                          arr.splice(dragOverIdx, 0, item);
                          setPlaylist(arr);
                        }
                        setDraggedIdx(null); setDragOverIdx(null);
                      }}
                      style={{ gap:0, animationDelay:`${Math.min(i*0.022,0.5)}s`, cursor:"grab", opacity: draggedIdx === i ? 0.3 : 1, background: dragOverIdx === i ? "rgba(255,255,255,0.08)" : undefined, borderTop: (dragOverIdx === i && i < (draggedIdx ?? 999)) ? `2px solid ${G}` : "none", borderBottom: (dragOverIdx === i && i > (draggedIdx ?? -1)) ? `2px solid ${G}` : "1px solid rgba(255,255,255,0.02)" }}>
                      <span className="drag-handle" style={{ fontSize:16, color:"rgba(255,255,255,0.3)", display:"flex", alignItems:"center", justifyContent:"flex-start" }}>
                        <span className="idx-num" style={{ fontSize:11, fontFamily:"monospace", color:"rgba(255,255,255,0.15)" }}>{i+1}</span>
                        <span className="drag-icon" style={{ display:"none" }}>⣿</span>
                      </span>
                      <div style={{ display:"flex", alignItems:"center", gap:12, minWidth:0, paddingRight:12 }}>
                        <div style={{ position:"relative", flexShrink:0, width:44, height:44, borderRadius:12, overflow:"hidden", cursor:"pointer", border: isP ? `2px solid ${G}` : "2px solid transparent", boxShadow: isP ? `0 0 16px rgba(34,197,94,0.4)` : "none", transition:"all 0.2s" }}
                          onMouseEnter={e => { playPreview(pid, t.previewUrl); (e.currentTarget.querySelector('.overlay') as HTMLElement).style.opacity="1"; }}
                          onMouseLeave={e => { stopPreview(); (e.currentTarget.querySelector('.overlay') as HTMLElement).style.opacity="0"; }}>
                          <img src={t.image} alt={t.name} style={{ width:"100%", height:"100%", objectFit:"cover", display:"block" }} />
                          <div className="overlay" style={{ position:"absolute", inset:0, background:"rgba(0,0,0,0.65)", display:"flex", alignItems:"center", justifyContent:"center", opacity:0, transition:"opacity 0.2s", fontSize:16, color:"#fff" }}>
                            {isP ? "🔊" : "▶"}
                          </div>
                        </div>
                        <div style={{ minWidth:0, flex:1 }}>
                          <p style={{ fontSize:13, fontWeight:600, margin:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", color: isP ? G : "rgba(255,255,255,0.88)", transition:"color 0.2s" }}>
                            {t.externalUrl
                              ? <a href={t.externalUrl} target="_blank" rel="noreferrer" style={{ color:"inherit", textDecoration:"none" }} onMouseEnter={e => (e.currentTarget.style.textDecoration="underline")} onMouseLeave={e => (e.currentTarget.style.textDecoration="none")}>{t.name}</a>
                              : t.name}
                          </p>
                          {t.albumName && <p style={{ fontSize:10, color:"rgba(255,255,255,0.18)", margin:"2px 0 0", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{t.albumName}</p>}
                        </div>
                      </div>
                      <span className="m-hide hidden md:block" style={{ fontSize:12, color:"rgba(255,255,255,0.28)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", paddingRight:8 }}>{t.artist}</span>
                      <span className="m-hide hidden md:block" style={{ fontSize:10, fontFamily:"monospace", color:"rgba(255,255,255,0.18)", textAlign:"right" }}>
                        {t.listeners >= 1_000_000 ? `${(t.listeners/1_000_000).toFixed(1)}M` : `${Math.round(t.listeners/1000)}K`}
                      </span>
                      <button className="del-btn btn"
                        onClick={() => removeTrack(i)}
                        style={{ fontSize:13, color:"rgba(255,255,255,0.1)", background:"none", border:"none", cursor:"pointer", fontFamily:"inherit", textAlign:"center", padding:0 }}
                        onMouseEnter={e => (e.currentTarget.style.color="#f87171")}
                        onMouseLeave={e => (e.currentTarget.style.color="rgba(255,255,255,0.1)")}>✕</button>
                    </div>
                  );
                })} 
              </div>
            </div>
          </div>
        )}
      </main>

      {/* MODAL VIBE CARD PREVIEW */}
      {cardPreviewUrl && (
        <div style={{ position:"fixed", inset:0, zIndex:1000, background:"rgba(0,0,0,0.85)", backdropFilter:"blur(12px)", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:24 }}>
          {/* Close button */}
          <button onClick={() => { URL.revokeObjectURL(cardPreviewUrl); setCardPreviewUrl(null); }} className="btn" style={{ position:"absolute", top:24, right:24, background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.1)", borderRadius:"50%", width:44, height:44, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", fontSize:18, cursor:"pointer" }}>✕</button>
          
          <div style={{ padding:8, background:"rgba(255,255,255,0.02)", border:"1px solid rgba(255,255,255,0.06)", borderRadius:32, boxShadow:"0 20px 60px rgba(0,0,0,0.3)" }}>
             <img src={cardPreviewUrl} alt="Vibe Card Preview" style={{ maxWidth:"100%", maxHeight:"65vh", borderRadius:24, objectFit:"contain" }} />
          </div>

          <div style={{ marginTop:32, display:"flex", gap:16, width:"100%", maxWidth:320 }}>
            <button className="btn" onClick={() => {
                const link = document.createElement("a");
                link.href = cardPreviewUrl;
                link.download = `VibeMixer_${Date.now()}.png`; 
                link.style.display = "none";
                link.addEventListener("click", (e) => e.stopPropagation());
                document.body.appendChild(link);
                link.click();
                setTimeout(() => document.body.removeChild(link), 1000);
                showToast("Vibe Card baixado 🖼️");
              }} 
              style={{ flex:1, padding:"16px 24px", borderRadius:16, background:G, border:"none", color:"#000", fontWeight:800, fontSize:15, display:"flex", alignItems:"center", justifyContent:"center", gap:8, cursor:"pointer" }}>
              ↓ Baixar Imagem
            </button>
          </div>
        </div>
      )}

      <audio ref={audioRef} onEnded={() => setPlayingId(null)} />
    </div>
  );
}
