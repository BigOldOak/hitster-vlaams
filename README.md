# Vlaamse Hitster — PWA

Een eenvoudige GitHub Pages PWA: QR-kaart scannen → bijhorende Spotify-track vanaf 0:00 starten. De speler toont geen tracktitel, artiest, albumhoes of metadata.

## Wat je nodig hebt
- Een Spotify-account met **Premium** voor playback via de Spotify Web API.
- Een Spotify Developer-app en de **Client ID**.
- GitHub Pages voor hosting via HTTPS.
- Een actieve Spotify-afspeelomgeving (bijvoorbeeld de Spotify-app op je telefoon). Als er geen actieve speler is, kan Spotify de playback-opdracht weigeren.

## 1. Spotify Developer Dashboard
Maak een app in het Spotify Developer Dashboard. Voeg als Redirect URI exact deze URL toe:

`https://bigoldoak.github.io/hitster-vlaams/`

Kopieer de Client ID. Gebruik geen client secret: deze app gebruikt Authorization Code with PKCE en draait volledig in de browser.

Benodigde OAuth-scope:
`user-modify-playback-state`

## 2. Kaartendatabase genereren
Het bestand `cards.json` bevat de kaart-ID → Spotify track URI mapping. Genereer het met dit Python-script in dezelfde map als `Selected_Songs.xlsx`:

```python
import json
import pandas as pd

df = pd.read_excel("Selected_Songs.xlsx", sheet_name="Sheet1")
cards = {}
for _, row in df.dropna(subset=["Lijstnr", "Spotify-URL"]).iterrows():
    card_id = f"BE-{int(row['Lijstnr']):03d}"
    url = str(row["Spotify-URL"]).strip()
    # Spotify track URI: spotify:track:<id>
    if "open.spotify.com/track/" in url:
        track_id = url.split("/track/")[1].split("?")[0].split("/")[0]
        uri = f"spotify:track:{track_id}"
    elif url.startswith("spotify:track:"):
        uri = url
    else:
        # Album/other links need manual conversion to a track URI.
        continue
    cards[card_id] = {"spotify_uri": uri}
with open("cards.json", "w", encoding="utf-8") as f:
    json.dump(cards, f, ensure_ascii=False, indent=2)
print(f"{len(cards)} trackkaarten opgenomen")
```

Controleer eventuele links die geen individuele track-URL zijn en voeg voor die kaarten de juiste track-URI toe.

## 3. GitHub Pages
1. Maak de repository `hitster-vlaams` onder `BigOldOak`.
2. Upload alle bestanden uit deze map naar de root van de repository.
3. Ga naar **Settings → Pages** en kies **Deploy from a branch**, branch `main`, folder `/ (root)`.
4. Wacht tot GitHub Pages de site publiceert.

## 4. Eerste gebruik
1. Open `https://bigoldoak.github.io/hitster-vlaams/` op je telefoon.
2. Open Instellingen, plak de Spotify Client ID en sla op.
3. Tik **Verbind Spotify** en keur de toegang goed.
4. Open Spotify op dezelfde telefoon en start eventueel een nummer zodat er een actieve speler is.
5. Keer terug naar Hitster en scan een kaart.
6. Installeer de PWA via **Toevoegen aan startscherm** in je browser.

## Gedrag
- Scannen van `?card=BE-069` zoekt de track op in `cards.json`.
- De app start die track vanaf 0:00.
- In het speelscherm staan alleen pauze/hervat en **Nieuwe kaart**.
- **Nieuwe kaart** pauzeert de huidige track en opent de scanner. Het roept niet Spotify's next-track endpoint aan.
- Er wordt geen huidige trackinformatie opgevraagd.

## Technische kanttekeningen
- Cameratoegang werkt alleen via HTTPS (GitHub Pages is HTTPS).
- Browser- en Spotify-beperkingen kunnen vereisen dat Spotify eerst manueel als actieve speler wordt geopend.
- Spotify kan playback-control toegang, Premium en een compatibel actief apparaat vereisen; test met één kaart voor je het met de groep gebruikt.
- De QR-code in de kaartjes verwijst naar de GitHub Pages-URL met `?card=BE-###`.
