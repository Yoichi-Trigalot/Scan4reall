# Relecture d'un Tome par Claude

Claude compare le texte OCR de chaque Page avec sa photo et renvoie des décisions que la PWA importe.
Il ne refait pas l'OCR et ne réécrit rien en place : tout ce qu'il ajoute se défait dans la PWA.

## Préparer le dossier

Sur l'iPhone, écran Vérification du Tome :

1. **Exporter le texte pour Claude** : `T01-relecture.json`.
2. Écran du Tome, **Envoyer au raccourci OCR**, case « Nettoyer la transparence » décochée : pour chaque lot,
   Préparer, Partager, puis **Enregistrer dans Fichiers** au lieu du raccourci. Les photos sont nommées
   comme les Pages (`T01-R0042.jpg`).

Sur le Mac, un dossier par Tome :

```text
T01/
  T01-relecture.json
  photos/T01-R0001.jpg …
  resultats/          ← écrit par Claude, une fiche par Page
```

## Ce que contient l'export

- `pages[]` : `nom`, `rang`, `captureId`, `ignoree`, `editeeALaMain`, `folio`, `aRevoir` (motifs : `vide`,
  `illisible`, `courte`, `suspects`), `brut` (texte OCR, ou sa version éditée à la main), `nettoye` (texte après
  nettoyage, Corrections déjà appliquées).
- `suspects[]` : chaque Mot suspect avec ses graphies, son nombre d'occurrences et jusqu'à 5 contextes.
- `lexique`, `corrections` : ce qui est déjà validé, à ne pas reproposer.

## Consigne pour Claude

Exigence n°1 : la fidélité au livre imprimé. Ne rien reformuler, ne rien moderniser, ne pas corriger une faute
qui est dans le livre.

**Passe A, texte seul, sur `suspects[]` :**

- Nom propre, terme japonais, mot étranger ou mot rare correctement écrit → `lexique`.
- Erreur d'OCR dont le bon mot est certain d'après le contexte (« oeste » → « geste ») → `corrections`, sans
  `rang` si toutes les occurrences sont la même erreur, avec `rang` sinon.
- Doute → ni l'un ni l'autre : une ligne dans `doutes.md`.

**Passe B, photo et texte, sur les Pages avec `aRevoir` non vide (hors `ignoree`) et celles où la passe A a
trouvé une erreur d'OCR :**

- Comparer `brut` à la photo `photos/<nom>.jpg`.
- Quelques mots faux → `corrections` avec le `rang` de la Page.
- Lignes manquantes ou phrase illisible → `textes` : le `brut` de la Page avec seulement ces passages
  retranscrits depuis la photo, le reste identique au caractère près, retours à la ligne compris.
- Photo illisible à cet endroit, ou doute → `doutes.md`, sans rien changer.
- Une fiche par Page dans `resultats/<nom>.json`, écrite dès que la Page est faite : une session interrompue
  reprend aux Pages sans fiche.

## Format du résultat

Chaque fiche de `resultats/` et le fichier final ont la même forme ; toutes les clés de contenu sont
facultatives :

```json
{
  "format": "scan4reall-resultat",
  "version": 1,
  "tome": 1,
  "lexique": ["Ikeda", "gohonzon"],
  "corrections": [{ "de": "oeste", "vers": "geste", "rang": 42 }],
  "textes": [{ "rang": 42, "captureId": "<recopié de l'export>", "texte": "<brut complet de la Page>" }]
}
```

`de` est la graphie exacte trouvée dans le texte. `captureId` est recopié de l'export : l'import refuse une Page
dont les Captures ont changé depuis.

Fusion des fiches en un seul fichier à importer :

```bash
jq -s '{format: "scan4reall-resultat", version: 1, tome: .[0].tome,
  lexique: (map(.lexique // []) | add | unique),
  corrections: (map(.corrections // []) | add | unique),
  textes: (map(.textes // []) | add)}' resultats/*.json > T01-resultat.json
```

## Outils de la relecture du Tome 1

Scripts écrits pendant la relecture du Tome 1, gardés dans `T01/outils/` (hors git, comme les photos). Chemins
en dur vers `T01/` : à adapter pour un autre Tome.

- `p.sh rang…` : affiche le `brut` de Pages ; `g.sh motif rang…` : cherche un motif (et les guillemets mal lus).
- `crop.sh rang "extrait"` : recadre la photo autour de l'extrait (`$S/img/` : photos réduites à 1300 px).
- `decisions.txt` (`C|rang ou *|de|vers`, `L|mot`) → `build_a.py relecture.json decisions.txt` : résultat de la
  passe A, chaque Correction vérifiée sur sa Page. `candidats.py` : pré-tri des Mots suspects.
- `fiche.py rang -` (JSON sur stdin : `corrections`, `remplacements` dans le `brut`, `note`) : fiche de passe B.
- `simu.ts` (`npx vite-node`) : rejoue l'import et le nettoyage avec le code de la PWA, compte les Mots suspects
  restants.

## Retour dans la PWA

Écran Vérification, **Importer le résultat**. L'import fusionne sans rien supprimer :

- les mots s'ajoutent au Lexique (retirables dans la section Lexique) ;
- les Corrections s'ajoutent (supprimables dans « Corrections du tome ») ;
- une Page retranscrite est enregistrée comme une édition à la main : l'OCR d'origine est conservé,
  « Rétablir le texte de l'OCR » l'annule.
