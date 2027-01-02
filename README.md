# Parutions Instagram · Sophie B.

Claude dépose ici les visuels (`media/`) et le planning (`programmation.json`).
Le workflow n8n de Sophie lit ce planning toutes les 5 minutes et publie sur Instagram à l'heure prévue.

Champs d'une parution : `id` (unique), `date` (heure de Paris avec `+01:00`), `type` (`post`, `carrousel`, `reel`, `story`), `medias` (chemins dans `media/`), `legende`, `couverture` (reel, facultatif), `test` (true = vérifie sans publier).

## Règle photos
Avant chaque programmation, vérifier `photos_utilisees.json` : une même photo au maximum une fois tous les 15 jours, jamais deux fois le même jour. Mettre le fichier à jour à chaque nouvelle programmation.

## Nom (depuis le 02/01/2027)
Ne plus écrire « Bel » nulle part dans les nouvelles publications. Signature des visuels : « SOPHIE B. · HYPNOSE · MAGNÉTISEUSE · COUPEUSE DE FEU ».
