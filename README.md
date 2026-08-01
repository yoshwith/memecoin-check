# Memecoin Check

Analizador de memecoins en tu navegador: pegás la direccion del contrato y revisa si cumple al menos **8 de 12 puntos** del filtro.

- 100% estatico (HTML + CSS + JS) — sin servidores
- Datos: [DexScreener](https://dexscreener.com), [GoPlus Security](https://gopluslabs.io), [CoinGecko](https://coingecko.com) (APIs publicas, CORS habilitado)
- Dark, tipografia Geist, acento azul

## Uso

Abrir `index.html` en cualquier navegador, o servir localmente:

```bash
python -m http.server 8137
# -> http://localhost:8137
```

### Deep link

`index.html?addr=<direccion>` analiza el token automaticamente al cargar.

## Los 12 criterios

| # | Criterio | Tipo |
|---|----------|------|
| 1 | Capitalizacion < $20M USD | auto |
| 2 | Liquidez bloqueada | auto (heuristica) |
| 3 | Distribucion sana | auto (heuristica) |
| 4 | Mas de 5.000 holders | auto |
| 5 | Comunidad activa | auto (heuristica) |
| 6 | Narrativa fuerte | manual |
| 7 | Volumen creciente | auto |
| 8 | Listada en CoinGecko | auto |
| 9 | Desarrollo activo | auto (heuristica) |
| 10 | Sin funciones peligrosas | auto (GoPlus) |
| 11 | Smart money acumulando | auto (heuristica) |
| 12 | Proximos catalizadores | manual |

Los items **manual** los confirmas vos con el checkbox; el score se actualiza al instante. Minimo 8/12 para pasar el filtro.

## Deploy (GitHub Pages)

El sitio se publica desde la rama `main` (carpeta raiz). Pasos:

1. Crear el repo en GitHub (o usar `publicar.bat` que lo hace todo: repo, push y Pages)
2. GitHub > repo > Settings > Pages > Source: **Deploy from a branch** > `main` / root
3. El sitio queda en `https://<usuario>.github.io/memecoin-check/`

> Nota: no es consejo financiero. Las heuristicas son orientativas; los puntos manuales los evaluas vos.
