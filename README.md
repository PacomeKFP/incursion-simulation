# Incursion de trois Terres

Simulation 3D de la collision gravitationnelle de trois planètes identiques à la Terre, de la distance Terre-Lune jusqu'à la fusion. Visite guidée de 3 min 46 rendue en temps réel dans le navigateur, avec caméra libre.

![Impact, 9 minutes après le contact](apercus/impact.jpg)

| | |
|---|---|
| ![Champ de gravité](apercus/gravite.jpg) | ![Champs magnétiques et équations de Maxwell](apercus/magnetisme.jpg) |
| ![Vue depuis l'océan, 17 minutes avant le contact](apercus/ocean.jpg) | ![Coupe interne, température](apercus/coupe.jpg) |
| ![Troisième choc](apercus/fusion.jpg) | ![Planète finale et disque de débris](apercus/planete-finale.jpg) |

## Lancement

- **Windows** : double-clic sur `Lancer sur le grand ecran.cmd`. Ouverture dans Chrome ou Edge, en plein écran sur l'écran externe s'il y en a un.
- **Autres systèmes** : ouverture de `Incursion de trois Terres.html` dans un navigateur récent avec WebGL2. Fichier autonome de 68 Mo, sans serveur.
- **Fichiers séparés** : `python -m http.server 8000 --directory app`, puis http://localhost:8000.

Cadence mesurée : 48 à 60 images par seconde en 1920 × 1080 sur un processeur graphique Intel intégré. Résolution interne ajustée automatiquement à la machine.

## Commandes

| Action | Commande |
|---|---|
| Lecture, pause | Espace |
| Recul, avance de 4 secondes | Flèches gauche et droite |
| Visite guidée, réaliste, gravité, magnétisme, coupe, au sol | Touches 0 à 5 |
| Plein écran, lois et méthode, interface masquée, son | F, L, H, S |
| Rotation, zoom, centrage sur une planète | Glisser, molette, double clic |

## Méthode

- **Matière** : 102 000 particules, 34 000 par Terre, finesse d'environ 360 km. Noyau de fer et manteau de roche.
- **Gravité** : loi de Newton, somme directe sur toutes les paires de particules.
- **Fluide** : hydrodynamique à particules lissées (SPH), noyau de Wendland C2, viscosité de choc de Monaghan, limiteur de Balsara.
- **Matériaux** : équation d'état de Tillotson, quatre paramètres recalés sur le modèle sismologique PREM.
- **Électromagnétisme** : un dipôle terrestre par noyau, champ exact d'un aimant en mouvement, quatre équations de Maxwell vérifiées en direct.
- **Rendu** : WebGL2, croûte attachée aux particules, atmosphère de Rayleigh et de Mie, magma coloré par le spectre de Planck.

Le panneau « Lois et méthode » de la page présente 27 lois physiques avec leurs valeurs à l'instant affiché.

## Résultat, 15 h 36 après le contact

| Grandeur | Valeur |
|---|---|
| Planète finale | 2,64 masses terrestres |
| Rayon | 11 300 km à l'équateur, 5 800 km aux pôles |
| Durée du jour | 2 h 50 environ |
| Disque de débris en orbite | 0,32 masse terrestre, soit 26 masses lunaires |
| Matière échappée | 0,03 masse terrestre |

## Contrôles

| Grandeur | Calcul | Référence |
|---|---|---|
| Rayon de la Terre au repos | 6 366 km | 6 371 km |
| Pesanteur au sol | 9,83 m/s² | 9,82 m/s² |
| Pression au centre (profil initial) | 365 GPa | 364 GPa |
| Dérive de l'énergie totale | 0,022 % | 0 |
| Dérive du moment cinétique | 2 × 10⁻⁵ % | 0 |

## Limites

- Scénario de départ : hypothèse de trois Terres lâchées 48 heures avant le contact.
- Résistance des roches, attraction de la Lune et du Soleil, refroidissement : absents du calcul.
- Magnétisme calculé à partir du mouvement, sans action en retour. Rapport avec la gravité de l'ordre de 10⁻¹⁵.
- Températures déduites de l'énergie interne avec une capacité thermique constante : ordre de grandeur au-delà de 10 000 K.
- Pression surestimée d'environ 20 % sur les quelques particules centrales, effet de la résolution.
- Océan et atmosphère : effet visuel uniquement. Relief exagéré 7 fois.

## Arborescence

| Dossier | Contenu |
|---|---|
| `app/` | Page, moteur de rendu, trajectoires compressées, textures |
| `calcul/` | Structure de la Terre, scénario, solveur WebGPU, compression, contrôles |
| `outils/` | Assemblage du fichier autonome |
| `apercus/` | Images de cette notice |

## Reprise du calcul

Prérequis : Python avec NumPy et SciPy, Chrome ou Edge avec WebGPU. Durée du calcul principal : environ 42 minutes sur un processeur graphique Intel intégré, 1,3 Go de résultats bruts.

Depuis le dossier `calcul`, serveur local dans un premier terminal :

```powershell
python serveur.py 8792
```

Une Terre à l'équilibre, puis ouverture de http://localhost:8792/calcul/solveur.html?run=relax34k jusqu'à la fin du calcul :

```powershell
python prepare.py relax34k 34000 sortie
```

Trois Terres, puis ouverture de http://localhost:8792/calcul/solveur.html?run=final :

```powershell
python scenario.py relax34k final sortie d0=6.5 rp=0.70 a=1.00 b=0.98 c=1.05 fin=60 "cad=[[0,3.3,0.15],[3.3,9.0,0.05],[9.0,18.0,0.1],[18.0,1000,0.25]]"
```

Sélection des instants, compression, contrôle :

```powershell
python choix_images.py sortie/final 200 sortie/images.json 3.8297
```

```powershell
python emballe.py sortie final ../app/data sortie/images.json
```

```powershell
python verifie_paquet.py sortie/final ../app/data
```

Fichier autonome, depuis la racine du dépôt :

```powershell
python outils/assemble.py "Incursion de trois Terres.html"
```

## Crédits

- Terre de jour : NASA Earth Observatory, Blue Marble Next Generation, juillet 2004.
- Terre de nuit : NASA Earth Observatory, Black Marble 2016.
- Nuages et relief : Solar System Scope, licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), assemblage du projet three.js, recadrés et recompressés.
- Polices : Barlow et Barlow Condensed, Google Fonts.
- Références scientifiques : liste complète dans le panneau « Lois et méthode ».
