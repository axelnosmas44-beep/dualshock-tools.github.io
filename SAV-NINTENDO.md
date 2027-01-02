# Tester une manette Nintendo en magasin

Ouvrir **SAV Manettes V12** dans Chrome ou Edge sur un PC équipé du Bluetooth. Utiliser le fichier HTML autonome téléchargé ou la version web en HTTPS. Depuis l’accueil, cliquer sur **Nintendo**.

## Connecter une manette

Sélectionner la console, puis le côté gauche, le côté droit ou la manette Pro. Chaque Joy-Con a son propre dossier. Détacher le Joy-Con de la console pour accéder au petit bouton SYNC sur la tranche.

| Modèles | Connexion |
| --- | --- |
| Joy-Con gauche, Joy-Con droit et manette Pro Switch | Dans les paramètres Bluetooth de Windows, ajouter un appareil. Maintenir SYNC jusqu’au défilement des voyants, puis choisir la manette. Dans l’application, cliquer sur **Connecter** et autoriser la manette dans le sélecteur WebHID. |
| Joy-Con 2 gauche, Joy-Con 2 droit et manette Pro Switch 2 | Activer le Bluetooth du PC et maintenir SYNC jusqu’au défilement des voyants. Cliquer sur **Connecter** et choisir la manette directement dans le sélecteur Bluetooth du navigateur. Cette connexion Bluetooth LE est expérimentale. |

Si la manette reste invisible, vérifier le modèle choisi, fermer les logiciels qui utilisent déjà la manette et relancer SYNC. Un refus d’accès, une incompatibilité ou une absence de données ne permettent pas de conclure à une panne. Le bouton **Rapport SAV (PDF)** reste utilisable pour saisir les contrôles réalisés sur une console.

## En cas de coupure ou de changement de manette

- **Même manette** — Rallumer la manette et rétablir le Bluetooth si nécessaire. Cliquer sur **Reconnecter**, puis sélectionner la même manette pour reprendre le dossier. Les résultats confirmés sont conservés. Relancer toute mesure interrompue.
- **Autre manette** — Télécharger le PDF du dossier en cours. Cliquer sur **Nouvelle manette**, confirmer la remise à zéro, choisir le modèle et cliquer sur **Connecter**. Le modèle peut aussi être changé directement après une déconnexion, avec confirmation.
- **Connexion sans réponse** — Fermer le sélecteur du navigateur s’il est ouvert ou cliquer sur **Annuler la connexion**. En cas de perte du signal, le rapport reste accessible sans recharger la page.

## Effectuer les contrôles

1. **Touches** — Appuyer puis relâcher trois fois chaque touche, y compris SL et SR sur la tranche des Joy-Con. Un seul appui suffit pour les clics des sticks, les commandes système et GL ou GR. Les touches validées passent au vert. Une fois toutes les touches validées, le test avance automatiquement.
2. **Sticks** — Faire deux tours complets en butée. Une couverture de 90 % minimum est nécessaire. Poser la manette, lâcher les sticks et cliquer sur **Mesurer au repos** pendant trois secondes. Vérifier la dérive au centre et l’écart de circularité avant de valider. Sur Switch, l’application tente de lire l’étalonnage utilisateur puis celui d’usine. En leur absence et sur Switch 2, les références sont estimées. Confirmer tout écart sur console. Le diagnostic seul ne modifie pas l’étalonnage.
3. **Mouvement** — Incliner la manette puis la faire pivoter et vérifier séparément les valeurs de l’accéléromètre et du gyroscope sur les trois axes. Ces valeurs sont indicatives.
4. **Souris** — Sur les Joy-Con 2 uniquement, déplacer la tranche sur une surface mate et vérifier les deux axes.
5. **Vibrations et voyants** — Lancer chaque commande et vérifier le résultat sur la manette avant de valider. Pour les voyants, vérifier les quatre positions une par une puis ensemble.
6. **Batterie** — Vérifier le niveau par paliers sur Switch ou la tension en volts sur Switch 2, si ces informations sont transmises. Aucune de ces lectures ne détermine l’usure. Voir le [guide batterie](SAV-BATTERIE.md) pour comparer des mesures de capacité ou d’autonomie.

## Éditer le rapport

Choisir **Échec** et préciser les touches, sticks ou capteurs concernés. Pour un contrôle indisponible, choisir **Passer**. Il reste « Non testé » dans le PDF. Les défauts confirmés apparaissent en tête du rapport. En cas de coupure, les relevés déjà effectués restent disponibles.

Ouvrir **Rapport SAV (PDF)**, scanner le code article, vérifier le modèle et les résultats, puis compléter les champs du magasin. Télécharger le PDF avant de cliquer sur **Nouvelle manette** pour tester l’autre côté. La réinitialisation efface le dossier en cours.

## Vérification technique

Les tests automatisés couvrent le décodage de données simulées, la correspondance des touches avec les dessins et les étalonnages. Exécuter `node --test tests/*.test.js` puis `npm run build:prod`. Les essais sur manettes physiques restent à effectuer avant utilisation pour une décision de SAV, en particulier sur Switch 2.

Références techniques consultées pour les formats Bluetooth et les commandes

- [Pilote Nintendo de Linux](https://github.com/torvalds/linux/blob/master/drivers/hid/hid-nintendo.c)
- [Joy-Con WebHID](https://github.com/tomayac/joy-con-webhid)
- [Démonstration Web Bluetooth pour Joy-Con 2](https://github.com/mascii/joy-con-2-web-bluetooth-api-demo)
- [Rapports Switch 2](https://github.com/ndeadly/switch2_controller_research/blob/master/hid_reports.md) et [commandes Switch 2](https://github.com/ndeadly/switch2_controller_research/blob/master/commands.md)

## Calibration permanente des sticks en V12

Sur Switch première génération uniquement, ouvrir **Calibrer les sticks** après connexion Bluetooth. Sélectionner le côté sur une Pro. Télécharger puis rouvrir le JSON pour vérifier les valeurs, leur empreinte et la correspondance avec la manette. Mesurer au repos deux secondes, puis effectuer deux tours complets. Pour restaurer, choisir une sauvegarde antérieure à la place de la mesure. Chaque opération exige une sauvegarde du réglage en cours et une confirmation explicite.

L’outil relit le type, l’identité et les données de calibration avant l’envoi. Une seule zone utilisateur de 11 octets est visée, à 0x8010 ou 0x801B. Le code contrôle la réponse et relit les octets. Il ne demande aucun effacement de secteur. Un refus ou une interruption impose une vérification sur console. Tester sur matériel de référence avant utilisation SAV. Un recentrage ne corrige pas l’usure physique.

- [Disposition de la mémoire](https://github.com/dekuNukem/Nintendo_Switch_Reverse_Engineering/blob/master/spi_flash_notes.md)
- [Commandes Bluetooth](https://github.com/dekuNukem/Nintendo_Switch_Reverse_Engineering/blob/master/bluetooth_hid_subcommands_notes.md)
- [Procédure et restauration](atelier/LIRE-MOI.txt)
