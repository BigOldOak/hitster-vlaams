# Fill in the two album-only rows with the exact track to play for each card.
# Replace the placeholder Spotify track IDs, then run this script.
import json

path = "cards.json"
with open(path, encoding="utf-8") as f:
    cards = json.load(f)

# TODO: obtain the intended track from each album and add its Spotify track URI.
cards["BE-014"] = {"spotify_uri": "spotify:track:REPLACE_WITH_TRACK_ID"}
cards["BE-177"] = {"spotify_uri": "spotify:track:REPLACE_WITH_TRACK_ID"}

with open(path, "w", encoding="utf-8") as f:
    json.dump(cards, f, ensure_ascii=False, indent=2)
